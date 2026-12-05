import { useEffect, useRef, useState } from 'react';
import { Mic, Square, X } from 'lucide-react';
import {
  blobToBase64,
  getSupportedAudioMimeType,
  normalizeAudioMimeType,
} from '../lib/audioUtils';

export interface RecordedAudioPayload {
  audioBase64: string;
  mimeType: string;
}

interface VoiceRecorderButtonProps {
  onRecorded: (payload: RecordedAudioPayload) => void | Promise<void>;
  disabled?: boolean;
  idleLabel?: string;
  stopLabel?: string;
  compact?: boolean;
  fullWidth?: boolean;
}

function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function VoiceRecorderButton({
  onRecorded,
  disabled = false,
  idleLabel = 'Speak',
  stopLabel = 'Stop & Send',
  compact = false,
  fullWidth = false,
}: VoiceRecorderButtonProps) {
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  function cleanupStream() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        mediaRecorderRef.current.stop();
      }
      cleanupStream();
    };
  }, []);

  async function startRecording() {
    setMicError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setMicError('Voice recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const supportedMime = getSupportedAudioMimeType();
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      chunksRef.current = [];
      cancelledRef.current = false;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const wasCancelled = cancelledRef.current;
        const recordedMime = normalizeAudioMimeType(
          recorder.mimeType || supportedMime || 'audio/webm',
        );
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];
        cleanupStream();
        setRecording(false);
        setElapsedSec(0);

        if (wasCancelled) {
          return;
        }
        if (blob.size < 400) {
          setMicError('Recording was too short. Please speak clearly and try again.');
          return;
        }

        void blobToBase64(blob)
          .then((audioBase64) =>
            onRecorded({
              audioBase64,
              mimeType: recordedMime,
            }),
          )
          .catch((err) => {
            setMicError(
              err instanceof Error
                ? err.message
                : 'Could not prepare voice recording.',
            );
          });
      };

      recorder.start(250);
      setRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          if (prev >= 119) {
            stopRecording();
            return prev;
          }
          return prev + 1;
        });
      }, 1000);
    } catch (err) {
      cleanupStream();
      setRecording(false);
      const message =
        err instanceof Error && /denied|notallowed|permission/i.test(err.message)
          ? 'Microphone access was denied. Please allow microphone permission in your browser.'
          : 'Could not access microphone.';
      setMicError(message);
    }
  }

  function stopRecording() {
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    } else {
      cleanupStream();
      setRecording(false);
    }
  }

  function cancelRecording() {
    cancelledRef.current = true;
    stopRecording();
  }

  return (
    <div className={`${fullWidth ? 'flex w-full' : 'inline-flex'} flex-col gap-1.5`}>
      {!recording ? (
        <button
          type="button"
          onClick={() => void startRecording()}
          disabled={disabled}
          title="Record voice in Urdu or English"
          className={`inline-flex items-center justify-center gap-2 border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text)] rounded-xl hover:bg-[var(--virsa-surface-alt)] transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
            fullWidth ? 'w-full h-full min-h-[3.25rem] px-4 py-3 text-sm font-medium' : compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-3 text-sm font-medium'
          }`}
        >
          <Mic className="w-4 h-4 text-[var(--virsa-accent)] shrink-0" />
          <span>{idleLabel}</span>
        </button>
      ) : (
        <div className={`inline-flex items-center gap-2 ${fullWidth ? 'w-full' : ''}`}>
          <button
            type="button"
            onClick={stopRecording}
            className={`inline-flex items-center justify-center gap-2 bg-[var(--virsa-accent)] text-white rounded-xl hover:bg-[var(--virsa-accent-hover)] transition-colors whitespace-nowrap cursor-pointer ${
              fullWidth ? 'flex-1 min-h-[3.25rem] px-4 py-3 text-sm font-medium' : compact ? 'px-3 py-2 text-xs font-medium' : 'px-4 py-3 text-sm font-medium'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full bg-white animate-pulse"
              aria-hidden="true"
            />
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>
              {stopLabel} ({formatSeconds(elapsedSec)})
            </span>
          </button>
          <button
            type="button"
            onClick={cancelRecording}
            aria-label="Cancel voice recording"
            title="Cancel recording"
            className="p-3 border border-[var(--virsa-border)] bg-[var(--virsa-surface)] text-[var(--virsa-text-muted)] rounded-xl hover:bg-[var(--virsa-surface-alt)] hover:text-[var(--virsa-text)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {micError && (
        <p className="text-xs text-[var(--virsa-accent)] leading-snug">{micError}</p>
      )}
    </div>
  );
}
