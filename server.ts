import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
];
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 750;
const unavailableModels = new Set<string>();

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isModelNotFoundError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  return status === 404 || /404|NOT_FOUND|no longer available/i.test(message);
}

function isRetryableError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status && [429, 500, 502, 503, 504].includes(status)) {
    return true;
  }
  return /503|UNAVAILABLE|429|RESOURCE_EXHAUSTED|500|502|504|timeout|overloaded|fetch failed/i.test(
    message,
  );
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
) {
  let lastError: unknown;
  const candidates = MODEL_CHAIN.filter((m) => !unavailableModels.has(m));
  const activeList = candidates.length > 0 ? candidates : MODEL_CHAIN;

  for (const model of activeList) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          ...params,
        });
      } catch (err) {
        lastError = err;
        if (isModelNotFoundError(err)) {
          unavailableModels.add(model);
          console.warn(`[${model}] unavailable (404); moving to fallback model.`);
          break;
        }
        const shouldRetry = isRetryableError(err) && attempt < MAX_RETRIES;
        console.warn(
          `[${model}] attempt ${attempt + 1}/${MAX_RETRIES + 1} failed:`,
          err instanceof Error ? err.message : err,
        );
        if (!shouldRetry) break;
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
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'virsa-archive' });
  });

  // Collector Agent: structures raw Urdu/English stories or pasted social posts
  app.post('/api/collector', async (req, res) => {
    try {
      const { rawText, sourceCredit, followUpAnswer, previousDraft } = req.body ?? {};
      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return res.status(400).json({ error: 'Please provide a story, tradition, or pasted post text.' });
      }

      const ai = getGenAIClient();
      const promptParts = [
        `Raw submission text:\n${rawText.trim()}`,
        sourceCredit && typeof sourceCredit === 'string' && sourceCredit.trim()
          ? `Provided source credit:\n${sourceCredit.trim()}`
          : 'No separate source credit field was provided (check if a source or credit is mentioned inside the text).',
      ];

      if (followUpAnswer && typeof followUpAnswer === 'string' && followUpAnswer.trim()) {
        promptParts.push(
          `Previous structured draft:\n${JSON.stringify(previousDraft ?? {})}`,
          `Contributor's answer to follow-up question:\n${followUpAnswer.trim()}`,
          'Incorporate the follow-up answer completely into the updated structured entry and set followUpQuestion to an empty string unless critical information is still impossible to determine.'
        );
      }

      const response = await generateWithRetryAndFallback(ai, {
        contents: promptParts.join('\n\n'),
        config: {
          systemInstruction: `You are the Collector Agent for Virsa, a Pakistani cultural heritage archive.
Your task is to read raw user submissions (typed in Urdu, Roman Urdu, or English, or pasted from social media posts) and structure them accurately for preservation.

Rules:
1. Extract and normalize into:
   - title: Clear, respectful archival title in English (include key Urdu/regional name if helpful, max 140 chars).
   - category: Must be one of "Recipe", "Remedy", "Craft", "Farming Method", "Folk Story".
   - region: Specific city, valley, or province in Pakistan (e.g., "Multan, Punjab", "Tharparkar, Sindh", "Quetta, Balochistan", "Hunza, Gilgit-Baltistan", "Swat, Khyber Pakhtunkhwa"). If unspecified, write "Unspecified region (needs confirmation)".
   - materialsOrSteps: Array of 1 to 15 clear, actionable items (ingredients, craft materials, farming steps, or key narrative beats). Preserve authentic local terms alongside plain English explanations.
   - learnedFrom: Who passed this down (e.g., grandmother, community elder, master artisan, family tradition). If unknown, write "Unspecified elder or lineage".
   - source: Explicit attribution (e.g., oral family memory, or social handle/URL/book if pasted). Combine with provided source credit if present. If missing, write "Community oral submission (source unstated)".
   - language: "Urdu" if primarily Urdu/Nastaliq or Roman Urdu, "English" if English, "Bilingual" if mixed.
   - summary: Concise 2-sentence archival abstract explaining the cultural significance.
2. Ask at most ONE followUpQuestion (1-2 sentences, warm and plain) ONLY if something important is missing or vague (such as missing region in Pakistan, missing key steps/materials, missing who it was learned from, or missing source credit for a pasted social post). If the submission already contains solid details across all fields, or if the contributor already answered a follow-up question, set followUpQuestion to "" (empty string).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: ['Recipe', 'Remedy', 'Craft', 'Farming Method', 'Folk Story'],
              },
              region: { type: Type.STRING },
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
            },
            required: [
              'title',
              'category',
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
      const message = err instanceof Error ? err.message : 'Collector agent failed.';
      console.error('Collector error:', message);
      return res.status(500).json({ error: message });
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
      const response = await generateWithRetryAndFallback(ai, {
        contents: `Evaluate this structured cultural heritage entry before saving to the Virsa archive:\n${JSON.stringify(entry, null, 2)}`,
        config: {
          systemInstruction: `You are the Checker Agent for Virsa, a Pakistani cultural heritage archive.
Perform two careful, honest audits on every entry before it is archived:

1. Health & Safety Claim Audit:
   - safetyStatus: "caution_flagged" if the entry makes unverified medical claims (e.g., claiming a home remedy cures serious diseases like cancer, diabetes, heart disease, or infections), recommends ingesting potentially toxic/unsafe raw substances (mercury, lead/surma, unboiled bitter kernels, concentrated essential oils, unsafe infant remedies like honey for babies under 1 year), or advises replacing professional medical care. Otherwise "verified_safe".
   - safetyNotes: Clear, respectful 1-3 sentence archival note. For remedies marked "caution_flagged", explain what claim is unverified or what precaution applies while preserving the cultural record as folk practice rather than medical advice. For non-medical or safe culinary/craft entries, briefly confirm no hazardous health claims are present.

2. Pakistan Practice Verification:
   - pakistanPracticeStatus:
     - "confirmed_pakistani" if this tradition, dish, craft, remedy, farming technique, or folk narrative is genuinely practiced in Pakistan (either uniquely Pakistani or an established part of Pakistani regional heritage).
     - "cross_regional_shared" if practiced in Pakistan AND widely shared across neighboring South Asian / Persian / Central Asian traditions (note which Pakistani regions practice it).
     - "needs_review" if there is no clear evidence that this tradition is practiced in Pakistan.
   - pakistanPracticeNotes: Clear 1-3 sentence note explaining where and how this tradition is practiced in Pakistan (or why it needs regional confirmation).`,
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
      const message = err instanceof Error ? err.message : 'Checker agent failed.';
      console.error('Checker error:', message);
      return res.status(500).json({ error: message });
    }
  });

  // Ask the Archive: grounded strictly in saved entries
  app.post('/api/archive/ask', async (req, res) => {
    try {
      const { question, entries } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Please enter a question for the archive.' });
      }
      if (!Array.isArray(entries) || entries.length === 0) {
        return res.json({
          answer: 'The archive currently has no saved entries to search.',
          citedEntryIds: [],
          citedTitles: [],
        });
      }

      const compactCorpus = entries.slice(0, 60).map((e: Record<string, unknown>) => ({
        id: e.id,
        title: e.title,
        category: e.category,
        region: e.region,
        materialsOrSteps: e.materialsOrSteps,
        learnedFrom: e.learnedFrom,
        source: e.source,
        summary: e.summary,
        safetyStatus: e.safetyStatus,
        safetyNotes: e.safetyNotes,
        pakistanPracticeNotes: e.pakistanPracticeNotes,
      }));

      const ai = getGenAIClient();
      const response = await generateWithRetryAndFallback(ai, {
        contents: `Question: ${question.trim()}\n\nSaved Virsa Archive Entries:\n${JSON.stringify(compactCorpus)}`,
        config: {
          systemInstruction: `You are the Virsa Archive Reference Assistant.
CRITICAL GROUNDING RULE:
- You MUST answer ONLY using facts explicitly present in the provided "Saved Virsa Archive Entries" JSON.
- Do NOT use external world knowledge or fill in unrecorded steps, ingredients, or historical facts that are not in the saved entries.
- If an entry has safetyStatus == "caution_flagged", include its safetyNotes caution clearly when mentioning that remedy.
- If the saved entries do not contain the answer to the user's question, state plainly: "This is not yet documented in the saved Virsa archive entries." and mention closely related saved topics if any exist.
- Respond in the same language as the question (Urdu or English) when appropriate, and populate citedEntryIds and citedTitles with ONLY the entries you actually used.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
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
            required: ['answer', 'citedEntryIds', 'citedTitles'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const result = JSON.parse(rawJson);
      return res.json(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Archive query failed.';
      console.error('Ask archive error:', message);
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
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
