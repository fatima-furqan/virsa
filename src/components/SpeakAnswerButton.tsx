import { useEffect, useRef, useState } from 'react';
import { Loader2, Square, Volume2 } from 'lucide-react';
import { requestSpeechAudioDataUrl } from '../lib/audioUtils';

interface SpeakAnswerButtonProps {
  text: string;
  label?: string;
}

export function SpeakAnswerButton({
  text,
  label = 'Listen',
}: SpeakAnswerButtonProps) {
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedTextRef = useRef<string>('');
  const cachedUrlRef = useRef<string>('');

  function stopPlayback() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlaying(false);
  }

  useEffect(() => {
    stopPlayback();
  }, [text]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  async function handleToggle() {
    if (playing) {
      stopPlayback();
      return;
    }
    if (!text.trim()) return;

    setError(null);
    setLoading(true);
    try {
      let audioUrl =
        cachedTextRef.current === text && cachedUrlRef.current
          ? cachedUrlRef.current
          : '';
      if (!audioUrl) {
        audioUrl = await requestSpeechAudioDataUrl(text);
        cachedTextRef.current = text;
        cachedUrlRef.current = audioUrl;
      }

      const audio = new Audio(audioUrl);
      audioRef.current = audio;
      audio.onended = () => {
        audioRef.current = null;
        setPlaying(false);
      };
      audio.onerror = () => {
        audioRef.current = null;
        setPlaying(false);
        setError('Could not play generated audio.');
      };
      await audio.play();
      setPlaying(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Speech playback unavailable.',
      );
      setPlaying(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={() => void handleToggle()}
        disabled={loading || !text.trim()}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--virsa-border)] bg-[var(--virsa-surface-alt)] text-[var(--virsa-text)] rounded-lg hover:border-[var(--virsa-primary)] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
      >
        {loading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]" />
            <span>...</span>
          </>
        ) : playing ? (
          <>
            <Square className="w-3 h-3 fill-current text-[var(--virsa-accent)]" />
            <span>Stop</span>
          </>
        ) : (
          <>
            <Volume2 className="w-3.5 h-3.5 text-[var(--virsa-primary)] dark:text-[var(--virsa-highlight)]" />
            <span>{label}</span>
          </>
        )}
      </button>
      {error && (
        <span className="text-[11px] text-[var(--virsa-accent)] max-w-xs text-end break-words">
          {error}
        </span>
      )}
    </div>
  );
}
