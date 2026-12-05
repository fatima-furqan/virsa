import 'dotenv/config';
import express from 'express';
import dns from 'dns/promises';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-flash-latest';
const LITE_FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 750;

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedTtsClient: GoogleGenAI | null = null;
let cachedTtsKey: string | undefined;

function getTtsGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment.');
  }
  if (!cachedTtsClient || cachedTtsKey !== apiKey) {
    cachedTtsClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedTtsKey = apiKey;
  }
  return cachedTtsClient;
}

function parseAudioPart(audioBase64: unknown, mimeType: unknown) {
  if (typeof audioBase64 !== 'string' || !audioBase64.trim()) {
    return null;
  }
  const stripped = audioBase64.includes(',')
    ? audioBase64.slice(audioBase64.indexOf(',') + 1)
    : audioBase64;
  const cleanMime =
    typeof mimeType === 'string' && mimeType.trim()
      ? mimeType.split(';')[0].trim()
      : 'audio/webm';
  return {
    inlineData: {
      mimeType: cleanMime,
      data: stripped.trim(),
    },
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function is429Error(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return status === 429 || /\b429\b|RESOURCE_EXHAUSTED/i.test(message);
}

function is503Error(err: unknown): boolean {
  if (is429Error(err)) {
    return false;
  }
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return status === 503 || /\b503\b|UNAVAILABLE/i.test(message);
}

function formatAgentError(err: unknown, defaultMessage: string): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (is429Error(err)) {
    return {
      status: 429,
      message:
        'Daily free-tier quota was reached across the primary and lite models. Wait for the quota reset or select a billing-enabled API key in Settings > Secrets.',
    };
  }
  if (is503Error(err)) {
    return {
      status: 503,
      message:
        'The AI service is temporarily experiencing high demand. Please try again in a few moments.',
    };
  }
  return {
    status: 500,
    message: raw.length > 260 ? `${defaultMessage} (${raw.slice(0, 200)}...)` : raw || defaultMessage,
  };
}

async function generateWithRetryAndLiteFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  customModelSequence?: string[],
) {
  let lastError: unknown;
  const modelSequence = customModelSequence ?? [PRIMARY_MODEL, ...LITE_FALLBACK_MODELS];

  for (const model of modelSequence) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          ...params,
        });
      } catch (err) {
        lastError = err;
        console.warn(
          `[${model}] attempt ${attempt + 1}/${MAX_RETRIES + 1} failed:`,
          err instanceof Error ? err.message : err,
        );
        // Never retry on 429; immediately fall back to the next lighter model
        if (is429Error(err)) {
          break;
        }
        // Only retry on 503
        const shouldRetry = is503Error(err) && attempt < MAX_RETRIES;
        if (!shouldRetry) {
          break;
        }
        const delayMs =
          BASE_BACKOFF_MS * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
        await sleep(delayMs);
      }
    }
  }

  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'virsa-archive' });
  });

  function isDisallowedIp(rawIp: string): boolean {
    const ip = rawIp.trim().toLowerCase();
    if (!ip) return true;
    if (ip.startsWith('::ffff:')) {
      return isDisallowedIp(ip.slice(7));
    }
    if (net.isIPv4(ip)) {
      const parts = ip.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return true;
      }
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return true;
      if (a === 169 && b === 254) return true;
      if (a === 172 && b >= 16 && b <= 31) return true;
      if (a === 192 && b === 168) return true;
      if (a === 100 && b >= 64 && b <= 127) return true;
      return false;
    }
    if (net.isIPv6(ip)) {
      if (ip === '::1' || ip === '::') return true;
      if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80')) return true;
      return false;
    }
    return true;
  }

  async function validateSafeExternalUrl(rawUrl: string): Promise<URL> {
    let parsed: URL;
    try {
      parsed = new URL(rawUrl.trim());
    } catch {
      throw new Error('Please enter a valid http or https link.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Only http and https links are supported.');
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      throw new Error('Local or internal hostnames are not allowed.');
    }
    if (net.isIP(host) && isDisallowedIp(host)) {
      throw new Error('Private or loopback IP addresses are not allowed.');
    }
    try {
      const records = await dns.lookup(host, { all: true });
      if (records.length === 0 || records.some((r) => isDisallowedIp(r.address))) {
        throw new Error('Target host resolves to a restricted address.');
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('restricted address')) {
        throw err;
      }
      throw new Error('Could not resolve link domain.');
    }
    return parsed;
  }

  function decodeHtmlEntities(str: string): string {
    return str
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&#x27;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }

  function extractSocialUrlHint(parsed: URL): { platform: string; suggestedAuthor: string } {
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const segments = parsed.pathname.split('/').filter(Boolean);
    let platform = host;
    let suggestedAuthor = '';

    if (host.includes('instagram.com')) {
      platform = 'Instagram';
      if (segments[0] && !['p', 'reel', 'reels', 'stories', 'explore'].includes(segments[0])) {
        suggestedAuthor = `@${segments[0]}`;
      }
    } else if (host.includes('tiktok.com')) {
      platform = 'TikTok';
      if (segments[0]?.startsWith('@')) suggestedAuthor = segments[0];
    } else if (host.includes('youtube.com') || host.includes('youtu.be')) {
      platform = 'YouTube';
      if (segments[0]?.startsWith('@')) suggestedAuthor = segments[0];
    } else if (host.includes('facebook.com') || host.includes('fb.watch')) {
      platform = 'Facebook';
    } else if (host === 'x.com' || host.includes('twitter.com')) {
      platform = 'X / Twitter';
      if (segments[0] && !['i', 'search', 'explore', 'hashtag'].includes(segments[0])) {
        suggestedAuthor = `@${segments[0]}`;
      }
    }
    return { platform, suggestedAuthor };
  }

  app.post('/api/social-preview', async (req, res) => {
    const { url } = req.body ?? {};
    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ error: 'Please paste a social media or webpage link.' });
    }

    let safeUrl: URL;
    try {
      safeUrl = await validateSafeExternalUrl(url);
    } catch (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid link provided.',
      });
    }

    const { platform, suggestedAuthor } = extractSocialUrlHint(safeUrl);

    try {
      let currentUrl = safeUrl;
      let response: Response | null = null;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5500);

      try {
        for (let hop = 0; hop < 3; hop++) {
          response = await fetch(currentUrl.toString(), {
            method: 'GET',
            redirect: 'manual',
            signal: controller.signal,
            headers: {
              'User-Agent': 'VirsaHeritageArchive/1.0 (https://virsa.pk)',
              Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
            },
          });

          if (response.status >= 300 && response.status < 400) {
            const loc = response.headers.get('location');
            if (!loc) break;
            const nextParsed = new URL(loc, currentUrl);
            currentUrl = await validateSafeExternalUrl(nextParsed.toString());
            continue;
          }
          break;
        }
      } finally {
        clearTimeout(timeout);
      }

      if (!response || !response.ok) {
        return res.json({
          reachable: false,
          platform,
          suggestedAuthor,
          title: '',
          description: '',
          imageUrl: '',
        });
      }

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        return res.json({
          reachable: false,
          platform,
          suggestedAuthor,
          title: '',
          description: '',
          imageUrl: '',
        });
      }

      const buffer = await response.arrayBuffer();
      const html = Buffer.from(buffer.slice(0, 512 * 1024)).toString('utf8');

      const metaMap = new Map<string, string>();
      const metaTags = html.match(/<meta\b[^>]{1,600}>/gi) ?? [];
      for (const tag of metaTags) {
        const keyMatch = tag.match(/\b(?:property|name)\s*=\s*["']([^"']{1,80})["']/i);
        const valMatch = tag.match(/\bcontent\s*=\s*["']([^"']{1,1200})["']/i);
        if (keyMatch && valMatch) {
          const k = keyMatch[1].toLowerCase().trim();
          if (!metaMap.has(k)) {
            metaMap.set(k, decodeHtmlEntities(valMatch[1]));
          }
        }
      }

      const titleMatch = html.match(/<title[^>]*>([^<]{1,300})<\/title>/i);
      const htmlTitle = titleMatch ? decodeHtmlEntities(titleMatch[1]) : '';
      const rawTitle = metaMap.get('og:title') || metaMap.get('twitter:title') || htmlTitle;
      const rawDesc =
        metaMap.get('og:description') ||
        metaMap.get('twitter:description') ||
        metaMap.get('description') ||
        '';
      const rawSite = metaMap.get('og:site_name') || metaMap.get('author') || '';
      const rawImage = metaMap.get('og:image') || metaMap.get('twitter:image') || '';

      let safeImage = '';
      if (rawImage && /^https?:\/\//i.test(rawImage)) {
        safeImage = rawImage;
      }

      const cleanTitle = rawTitle.trim();
      const cleanDesc = rawDesc.trim();
      const isGenericLoginTitle =
        !cleanDesc &&
        /^(instagram|tiktok|facebook|x|twitter|youtube|log\s*in.*|sign\s*in.*|page not found.*)$/i.test(
          cleanTitle,
        );
      const hasUsefulMeta = Boolean((cleanTitle && !isGenericLoginTitle) || cleanDesc);

      return res.json({
        reachable: hasUsefulMeta,
        platform: rawSite || platform,
        suggestedAuthor,
        title: hasUsefulMeta ? cleanTitle : '',
        description: cleanDesc,
        imageUrl: safeImage,
      });
    } catch {
      return res.json({
        reachable: false,
        platform,
        suggestedAuthor,
        title: '',
        description: '',
        imageUrl: '',
      });
    }
  });

  // Helper to normalize image inlineData
  function parseImagePart(imageBase64: unknown, mimeType: unknown) {
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      return null;
    }
    const stripped = imageBase64.includes(',')
      ? imageBase64.slice(imageBase64.indexOf(',') + 1)
      : imageBase64;
    const cleanMime =
      typeof mimeType === 'string' && mimeType.trim().startsWith('image/')
        ? mimeType.split(';')[0].trim()
        : 'image/jpeg';
    return {
      inlineData: {
        mimeType: cleanMime,
        data: stripped.trim(),
      },
    };
  }

  // Collector Agent: structures raw Urdu/English stories, voice recordings, or pasted social posts
  app.post('/api/collector', async (req, res) => {
    try {
      const {
        rawText,
        audioBase64,
        mimeType,
        sourceCredit,
        followUpAnswer,
        followUpAudioBase64,
        followUpMimeType,
        previousDraft,
      } = req.body ?? {};

      const initialAudioPart = parseAudioPart(audioBase64, mimeType);
      const followUpAudioPart = parseAudioPart(followUpAudioBase64, followUpMimeType);
      const hasRawText = typeof rawText === 'string' && rawText.trim().length > 0;

      if (!hasRawText && !initialAudioPart) {
        return res.status(400).json({
          error: 'Please type a story, paste a post, record voice input, or upload an image/audio file.',
        });
      }

      const ai = getGenAIClient();
      const promptParts = [
        hasRawText
          ? `Raw submission text:\n${rawText.trim()}`
          : 'Listen to the attached voice recording from the contributor (spoken in Urdu, Roman Urdu, English, or a regional Pakistani language). Transcribe it verbatim into the "transcript" field in its original spoken language (using Urdu script if spoken in Urdu, or English if spoken in English) and structure the cultural heritage entry from it.',
        sourceCredit && typeof sourceCredit === 'string' && sourceCredit.trim()
          ? `Provided source credit:\n${sourceCredit.trim()}`
          : 'No separate source credit field was provided (check if a source or credit is mentioned inside the text or recording).',
      ];

      const hasFollowUpText =
        typeof followUpAnswer === 'string' && followUpAnswer.trim().length > 0;

      if (hasFollowUpText || followUpAudioPart) {
        promptParts.push(
          `Previous structured draft:\n${JSON.stringify(previousDraft ?? {})}`,
          hasFollowUpText
            ? `Contributor's answer to follow-up question:\n${followUpAnswer.trim()}`
            : 'Listen to the attached audio reply to the Collector follow-up question. Transcribe the spoken reply into "followUpTranscript" and incorporate all details into the updated structured draft.',
          'Incorporate the follow-up answer completely into the updated structured entry and set followUpQuestion to an empty string unless critical information is still impossible to determine.',
        );
      }

      const contentParts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      if (followUpAudioPart) {
        contentParts.push(followUpAudioPart);
      } else if (initialAudioPart) {
        contentParts.push(initialAudioPart);
      }
      contentParts.push({ text: promptParts.join('\n\n') });

      const response = await generateWithRetryAndLiteFallback(ai, {
        contents: { parts: contentParts },
        config: {
          systemInstruction: `You are the Collector Agent for Virsa, a Pakistani cultural heritage archive.
Your task is to read raw user submissions—or listen directly to voice recordings (in Urdu, Punjabi, Sindhi, Pashto, Balochi, Roman Urdu, or English)—and structure them accurately for preservation.

Taxonomy (choose the single best match):
- "Food": ["Main dishes", "Breads", "Sweets", "Drinks", "Pickles and preserves"]
- "Clothes": ["Embroidery", "Traditional wear", "Shawls and textiles", "Jewellery"]
- "Places": ["Forts and palaces", "Mosques and shrines", "Archaeological sites", "Gardens"]
- "Folk Stories": ["Legends", "Folk songs", "Proverbs", "Lullabies"]
- "Crafts": ["Pottery", "Woodwork", "Truck art", "Weaving"]
- "Remedies": ["Herbal", "Home remedies", "Dietary"]
- "Farming": ["Crops", "Irrigation", "Seasonal practices", "Livestock"]

Provinces (pick one exact enum):
"Punjab", "Sindh", "Balochistan", "Khyber Pakhtunkhwa", "Gilgit-Baltistan", "Azad Kashmir", "Islamabad", "Pakistan" (use "Pakistan" only if truly nationwide or unspecified).

Rules:
1. If audio is attached for the story, put a faithful verbatim transcription in "transcript" (preserve Urdu script when spoken in Urdu). If audio is attached for a follow-up reply, put the spoken reply transcription in "followUpTranscript".
2. Extract and normalize into:
   - title: Clear, respectful archival title in English (include key Urdu/regional name if helpful, max 140 chars).
   - mainCategory: One of the 7 main categories above.
   - subCategory: One of the exact sub-categories listed for the chosen mainCategory.
   - province: Matching Pakistani province or "Pakistan".
   - region: Specific city, valley, or area in Pakistan (e.g., "Multan, Punjab", "Bhitshah, Sindh", "Quetta, Balochistan", "Hunza, Gilgit-Baltistan", "Swat, Khyber Pakhtunkhwa").
   - locationName: Specific landmark, bazaar, fort, mosque, village, or city if mentioned (e.g., "Lahore Fort, Lahore" or "Namak Mandi, Peshawar"), otherwise "".
   - latitude & longitude: Approximate WGS84 decimal coordinates in Pakistan (latitude between 23.5 and 37.5, longitude between 60.8 and 77.8) whenever a recognizable city, village, landmark, valley, or place in Pakistan is mentioned. If no geographic location is identifiable, set both latitude and longitude to null.
   - materialsOrSteps: Array of 1 to 15 clear, actionable items (ingredients, garments/craft details, architectural highlights, farming steps, or narrative beats). Preserve authentic local terms alongside plain English explanations.
   - learnedFrom: Who passed this down (e.g., grandmother, community elder, master artisan, historical chronicle). If unknown, write "Unspecified elder or lineage".
   - source: Explicit attribution (e.g., oral family memory, or social handle/URL/book if pasted). Combine with provided source credit if present. If missing, write "Community oral submission (source unstated)".
   - language: "Urdu" if primarily Urdu/Nastaliq or Roman Urdu, "English" if English, "Bilingual" if mixed.
   - summary: Concise 2-sentence archival abstract explaining the cultural significance.
3. Ask at most ONE followUpQuestion (1-2 sentences, warm and plain) ONLY if something important is missing or vague (such as missing city/region in Pakistan, missing key steps/details, missing who it was learned from, or missing source credit for a pasted social post). If solid details exist or the user already answered a follow-up, set followUpQuestion to "".`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              mainCategory: {
                type: Type.STRING,
                enum: ['Food', 'Clothes', 'Places', 'Folk Stories', 'Crafts', 'Remedies', 'Farming'],
              },
              subCategory: { type: Type.STRING },
              province: {
                type: Type.STRING,
                enum: [
                  'Punjab',
                  'Sindh',
                  'Balochistan',
                  'Khyber Pakhtunkhwa',
                  'Gilgit-Baltistan',
                  'Azad Kashmir',
                  'Islamabad',
                  'Pakistan',
                ],
              },
              region: { type: Type.STRING },
              locationName: { type: Type.STRING },
              latitude: { type: Type.NUMBER, nullable: true },
              longitude: { type: Type.NUMBER, nullable: true },
              materialsOrSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              learnedFrom: { type: Type.STRING },
              source: { type: Type.STRING },
              language: {
                type: Type.STRING,
                enum: ['English', 'Urdu', 'Bilingual'],
              },
              summary: { type: Type.STRING },
              followUpQuestion: {
                type: Type.STRING,
                description: 'One follow-up question if an important detail is missing, otherwise empty string.',
              },
              transcript: {
                type: Type.STRING,
                description: 'Verbatim transcription when audio story is submitted.',
              },
              followUpTranscript: {
                type: Type.STRING,
                description: 'Verbatim transcription when audio follow-up reply is submitted.',
              },
            },
            required: [
              'title',
              'mainCategory',
              'subCategory',
              'province',
              'region',
              'materialsOrSteps',
              'learnedFrom',
              'source',
              'language',
              'summary',
              'followUpQuestion',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      return res.json({ draft: parsed });
    } catch (err) {
      const formatted = formatAgentError(err, 'Collector agent failed.');
      console.error('Collector error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Checker Agent: audits unsafe/unverified health claims and verifies Pakistani practice
  app.post('/api/checker', async (req, res) => {
    try {
      const { entry } = req.body ?? {};
      if (!entry || typeof entry !== 'object') {
        return res.status(400).json({ error: 'Structured entry is required for verification.' });
      }

      const ai = getGenAIClient();
      const response = await generateWithRetryAndLiteFallback(ai, {
        contents: `Evaluate this structured cultural heritage entry before saving to the Virsa archive:\n${JSON.stringify(entry, null, 2)}`,
        config: {
          systemInstruction: `You are the Checker Agent for Virsa, a Pakistani cultural heritage archive.
Perform two careful, honest audits on every entry (covering Food, Clothes, Places, Folk Stories, Crafts, Remedies, and Farming) before it is archived:

1. Health & Safety Claim Audit:
   - safetyStatus: "caution_flagged" if the entry makes unverified medical claims (e.g., claiming a home remedy cures serious diseases like cancer, diabetes, heart disease, or infections), recommends ingesting potentially toxic/unsafe raw substances (mercury, lead/surma, unboiled bitter kernels, concentrated essential oils, unsafe infant remedies like honey for babies under 1 year), or advises replacing professional medical care. Otherwise "verified_safe".
   - safetyNotes: Clear, respectful 1-3 sentence archival note. For remedies marked "caution_flagged", explain what claim is unverified or what precaution applies while preserving the cultural record as folk practice rather than medical advice. For culinary, clothing, historic place, craft, farming, or folk story entries without hazardous medical claims, briefly confirm no hazardous health claims are present.

2. Pakistan Practice Verification:
   - pakistanPracticeStatus:
     - "confirmed_pakistani" if this tradition, dish, garment, historic place, craft, remedy, farming technique, or folk narrative is genuinely practiced or located in Pakistan.
     - "cross_regional_shared" if practiced in Pakistan AND widely shared across neighboring South Asian / Persian / Central Asian traditions (note which Pakistani provinces/regions practice it).
     - "needs_review" if there is no clear evidence that this tradition or place is connected to Pakistan.
   - pakistanPracticeNotes: Clear 1-3 sentence note explaining where and how this tradition or landmark exists in Pakistan (referencing province/area) or why it needs regional confirmation.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              safetyStatus: {
                type: Type.STRING,
                enum: ['verified_safe', 'caution_flagged'],
              },
              safetyNotes: { type: Type.STRING },
              pakistanPracticeStatus: {
                type: Type.STRING,
                enum: ['confirmed_pakistani', 'cross_regional_shared', 'needs_review'],
              },
              pakistanPracticeNotes: { type: Type.STRING },
            },
            required: [
              'safetyStatus',
              'safetyNotes',
              'pakistanPracticeStatus',
              'pakistanPracticeNotes',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const verification = JSON.parse(rawJson);
      return res.json({ verification });
    } catch (err) {
      const formatted = formatAgentError(err, 'Checker agent failed.');
      console.error('Checker error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Image Reader / Vision Extractor: reads handwritten Urdu/English recipes/notes OR identifies cultural artifacts/places
  app.post('/api/extract-image', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body ?? {};
      const imagePart = parseImagePart(imageBase64, mimeType);
      if (!imagePart) {
        return res.status(400).json({ error: 'An image file is required for vision reading.' });
      }

      const ai = getGenAIClient();
      const response = await generateWithRetryAndLiteFallback(ai, {
        contents: {
          parts: [
            imagePart,
            {
              text: `Inspect this uploaded image carefully for a Pakistani cultural heritage archive.
- If the image contains handwritten or printed text (for example an Urdu/English handwritten family recipe, remedy notebook page, proverb, or heritage plaque), transcribe ALL readable text accurately (preserving Urdu script if written in Urdu, or English if in English) and mention any context cues (title, headings, ingredients, notes).
- If the image shows a physical object, dish, embroidery/dress, craft, farming practice, or historical monument/building without long text, describe what is shown in rich, factual detail (craft technique, garments/patterns, ingredients visible, or monument features and likely Pakistani region if identifiable).`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              extractedText: {
                type: Type.STRING,
                description: 'Transcribed handwritten/printed text or detailed heritage description of the photo.',
              },
              detectedType: {
                type: Type.STRING,
                enum: ['handwritten_or_text', 'artifact_or_scene', 'mixed'],
              },
            },
            required: ['extractedText', 'detectedType'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      return res.json(parsed);
    } catch (err) {
      const formatted = formatAgentError(err, 'Image reading failed.');
      console.error('Extract image error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Urdu Translation Endpoint: translates an entry's title, summary, and materialsOrSteps into natural Urdu for caching
  app.post('/api/translate-urdu', async (req, res) => {
    try {
      const { title, summary, materialsOrSteps } = req.body ?? {};
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Entry title is required for translation.' });
      }

      const stepsArray = Array.isArray(materialsOrSteps)
        ? materialsOrSteps.map((item) => String(item)).slice(0, 20)
        : [];

      const ai = getGenAIClient();
      const response = await generateWithRetryAndLiteFallback(ai, {
        contents: `Translate this Pakistani cultural heritage entry into clear, natural, respectful Urdu (Nastaliq-friendly standard Pakistani Urdu script). Keep cultural terms recognizable and retain the exact array length for steps.

Input JSON:
${JSON.stringify({ title, summary: summary ?? '', materialsOrSteps: stepsArray })}`,
        config: {
          systemInstruction:
            'You are a literary Pakistani Urdu translator for Virsa. Translate the title (max 220 chars), summary (max 900 chars), and each item of materialsOrSteps (same count, each max 750 chars) accurately into natural Urdu script without omitting facts.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              urduTitle: { type: Type.STRING },
              urduSummary: { type: Type.STRING },
              urduMaterialsOrSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['urduTitle', 'urduSummary', 'urduMaterialsOrSteps'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson);
      return res.json(parsed);
    } catch (err) {
      const formatted = formatAgentError(err, 'Urdu translation failed.');
      console.error('Translate Urdu error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Ask the Archive: grounded strictly in saved entries (supports text or voice input)
  app.post('/api/archive/ask', async (req, res) => {
    try {
      const { question, audioBase64, mimeType, entries } = req.body ?? {};
      const audioPart = parseAudioPart(audioBase64, mimeType);
      const hasQuestionText = typeof question === 'string' && question.trim().length > 0;

      if (!hasQuestionText && !audioPart) {
        return res.status(400).json({
          error: 'Please enter or speak a question for the archive.',
        });
      }
      if (!Array.isArray(entries) || entries.length === 0) {
        return res.json({
          recognizedQuestion: hasQuestionText ? question.trim() : '',
          answer: 'The archive currently has no saved entries to search.',
          citedEntryIds: [],
          citedTitles: [],
        });
      }

      const compactCorpus = entries.slice(0, 75).map((e: Record<string, unknown>) => ({
        id: e.id,
        title: e.title,
        urduTitle: e.urduTitle,
        mainCategory: e.mainCategory ?? e.category,
        subCategory: e.subCategory,
        province: e.province,
        region: e.region,
        locationName: e.locationName,
        materialsOrSteps: e.materialsOrSteps,
        learnedFrom: e.learnedFrom,
        source: e.source,
        summary: e.summary,
        safetyStatus: e.safetyStatus,
        safetyNotes: e.safetyNotes,
        pakistanPracticeNotes: e.pakistanPracticeNotes,
      }));

      const contentParts: Array<
        { inlineData: { mimeType: string; data: string } } | { text: string }
      > = [];
      if (audioPart) {
        contentParts.push(audioPart);
        contentParts.push({
          text: `Listen carefully to the user's spoken question in the audio clip (it may be in Urdu, Roman Urdu, English, Punjabi, Sindhi, Pashto, or Balochi). Put the exact transcription of what they asked into "recognizedQuestion", and answer their question using ONLY the Saved Virsa Archive Entries below.\n\nSaved Virsa Archive Entries:\n${JSON.stringify(compactCorpus)}`,
        });
      } else {
        contentParts.push({
          text: `Question: ${question.trim()}\n\nSaved Virsa Archive Entries:\n${JSON.stringify(compactCorpus)}`,
        });
      }

      const ai = getGenAIClient();
      const response = await generateWithRetryAndLiteFallback(ai, {
        contents: { parts: contentParts },
        config: {
          systemInstruction: `You are the Virsa Archive Reference Assistant.
CRITICAL GROUNDING RULE:
- You MUST answer ONLY using facts explicitly present in the provided "Saved Virsa Archive Entries" JSON.
- Do NOT use external world knowledge or fill in unrecorded steps, ingredients, or historical facts that are not in the saved entries.
- If an entry has safetyStatus == "caution_flagged", include its safetyNotes caution clearly when mentioning that remedy.
- If the saved entries do not contain the answer to the user's question, state plainly (in the same language as the user's question): "This is not yet documented in the saved Virsa archive entries." and mention closely related saved topics if any exist.
- Respond in the same language as the user's text or spoken question (Urdu script if asked in Urdu, or English if asked in English), populate recognizedQuestion with the user's question (or clean transcription of their audio), and populate citedEntryIds and citedTitles with ONLY the entries you actually used.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recognizedQuestion: { type: Type.STRING },
              answer: { type: Type.STRING },
              citedEntryIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              citedTitles: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['recognizedQuestion', 'answer', 'citedEntryIds', 'citedTitles'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const result = JSON.parse(rawJson);
      return res.json(result);
    } catch (err) {
      const formatted = formatAgentError(err, 'Archive query failed.');
      console.error('Ask archive error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Voice transcription helper (Urdu, English, or regional Pakistani speech)
  app.post('/api/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      const audioPart = parseAudioPart(audioBase64, mimeType);
      if (!audioPart) {
        return res.status(400).json({ error: 'Audio recording is required for transcription.' });
      }
      const ai = getGenAIClient();
      const response = await generateWithRetryAndLiteFallback(
        ai,
        {
          contents: {
            parts: [
              audioPart,
              {
                text: 'Transcribe this spoken audio verbatim in its original language (use Urdu script if spoken in Urdu/Punjabi, or English if spoken in English). Return only the spoken words without extra commentary.',
              },
            ],
          },
        },
        ['gemini-3.5-transcribe', PRIMARY_MODEL, ...LITE_FALLBACK_MODELS],
      );
      return res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const formatted = formatAgentError(err, 'Audio transcription failed.');
      console.error('Transcribe error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Text-to-Speech endpoint so users can listen to the agent's answer
  app.post('/api/tts', async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text is required to generate speech.' });
      }
      const ttsAi = getTtsGenAIClient();
      const clipped = text.trim().slice(0, 2000);
      const response = await generateWithRetryAndLiteFallback(
        ttsAi,
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: clipped,
                  speechMetadata: {
                    style: 'Clear, warm, articulate cultural archivist',
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
            },
          },
        },
        ['gemini-3.8-flash-lite-tts'],
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error('Speech synthesis returned empty audio.');
      }
      return res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const formatted = formatAgentError(err, 'Speech synthesis failed.');
      console.error('TTS error:', formatted.message);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  const distPath = path.resolve(__dirname, 'dist');
  const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.K_SERVICE) ||
    (process.env.NODE_ENV !== 'development' && hasBuiltDist);

  if (isProduction) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Virsa server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Virsa server:', err);
  process.exit(1);
});
