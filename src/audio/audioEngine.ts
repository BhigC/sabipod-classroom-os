import type { SomaLoopStore } from '../storage/db';
import type { LanguageCode } from '../types/domain';

export const ORAL_VAD_MIN_ACTIVE_MS = 350;
export const DEFAULT_VAD_RMS_THRESHOLD = 0.02;
export const VAD_FRAME_DURATION_MS = 20;

export type PromptAudioSource = 'teacher_blob' | 'speech_synthesis' | 'chime_fallback';

export interface PlayPromptAudioOptions {
  promptKey: string;
  spokenText: string;
  languageCode: LanguageCode;
  store: SomaLoopStore;
}

export interface ChildRecorderStopResult {
  activeMs: number;
  meetsThreshold: boolean;
  durationMs: number;
  hasEcho: boolean;
}

export interface RamOnlyChildRecorder {
  readonly isSupported: boolean;
  start(): Promise<void>;
  stop(): Promise<ChildRecorderStopResult>;
  playLastEcho(): Promise<boolean>;
  dispose(): void;
}

/**
 * Computes active speech duration in milliseconds across deterministic 20ms PCM frames
 * using Root Mean Square (RMS) energy thresholding.
 */
export function analyzeVoiceActivityMs(
  samples: Float32Array,
  sampleRate: number,
  rmsThreshold: number = DEFAULT_VAD_RMS_THRESHOLD,
): number {
  if (samples.length === 0 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return 0;
  }

  const frameSize = Math.max(1, Math.floor((sampleRate * VAD_FRAME_DURATION_MS) / 1000));
  let activeMs = 0;

  for (let offset = 0; offset < samples.length; offset += frameSize) {
    const end = Math.min(samples.length, offset + frameSize);
    const count = end - offset;
    let sumSquares = 0;
    for (let i = offset; i < end; i++) {
      const sample = samples[i];
      sumSquares += sample * sample;
    }
    const rms = Math.sqrt(sumSquares / count);
    if (rms >= rmsThreshold) {
      activeMs += (count / sampleRate) * 1000;
    }
  }

  return Math.round(activeMs * 100) / 100;
}

/**
 * Returns true when detected active vocal duration meets or exceeds the 350ms oral-attempt gate.
 */
export function meetsOralVadThreshold(activeMs: number): boolean {
  return Number.isFinite(activeMs) && activeMs >= ORAL_VAD_MIN_ACTIVE_MS;
}

function getAudioContextConstructor(): typeof AudioContext | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext;
}

function playGentleChime(): void {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startAt = now + idx * 0.11;
      const endAt = startAt + 0.18;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startAt);

      gain.gain.setValueAtTime(0.0001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.07, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(endAt);
    });

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 400);
  } catch {
    // Headless / blocked audio context safely degrades to silent no-op.
  }
}

/**
 * Plays an offline prompt using the 3-tier SomaLoop cascade:
 * 1. Teacher-recorded local voice blob in IndexedDB (`teacher_blob`)
 * 2. Local OS Web Speech synthesis (`speech_synthesis`)
 * 3. Gentle Web Audio chime (`chime_fallback`)
 */
export async function playPromptAudio(
  opts: PlayPromptAudioOptions,
): Promise<PromptAudioSource> {
  // Tier 1: Teacher local voice recording from IndexedDB
  try {
    const clip = await opts.store.getTeacherVoiceBlob(opts.promptKey);
    if (
      clip &&
      clip.blob.size > 0 &&
      typeof Audio !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      const objectUrl = URL.createObjectURL(clip.blob);
      let revoked = false;
      let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
      const revokeOnce = () => {
        if (fallbackTimer !== undefined) {
          clearTimeout(fallbackTimer);
          fallbackTimer = undefined;
        }
        if (!revoked) {
          revoked = true;
          URL.revokeObjectURL(objectUrl);
        }
      };

      try {
        const audio = new Audio(objectUrl);
        audio.addEventListener?.('ended', revokeOnce, { once: true });
        audio.addEventListener?.('error', revokeOnce, { once: true });
        fallbackTimer = setTimeout(revokeOnce, Math.max(clip.durationMs + 1000, 6000));
        await Promise.resolve(audio.play());
        return 'teacher_blob';
      } catch {
        revokeOnce();
      }
    }
  } catch {
    // Fall through to Web Speech / chime
  }

  // Tier 2: Offline Web Speech Synthesis
  try {
    if (
      typeof window !== 'undefined' &&
      'speechSynthesis' in window &&
      window.speechSynthesis &&
      typeof SpeechSynthesisUtterance !== 'undefined'
    ) {
      const synth = window.speechSynthesis;
      const hasUsableVoices =
        typeof synth.getVoices !== 'function' || synth.getVoices().length > 0;
      if (hasUsableVoices) {
        synth.cancel?.();
        const utterance = new SpeechSynthesisUtterance(opts.spokenText);
        utterance.lang = opts.languageCode;
        utterance.rate = 0.9;
        synth.speak(utterance);
        return 'speech_synthesis';
      }
    }
  } catch {
    // Fall through to chime
  }

  // Tier 3: Gentle offline Web Audio chime
  playGentleChime();
  return 'chime_fallback';
}

function mergeFloat32Chunks(chunks: Float32Array[]): Float32Array {
  let totalLength = 0;
  for (const chunk of chunks) {
    totalLength += chunk.length;
  }
  const merged = new Float32Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged;
}

/**
 * Creates a transient RAM-only child speech recorder for immediate oral practice & echo.
 * Privacy-by-design: child audio is NEVER persisted to IndexedDB or disk; ObjectURLs are
 * revoked immediately on the next recording start or `dispose()`.
 */
export function createRamOnlyChildRecorder(): RamOnlyChildRecorder {
  const isSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  let mediaRecorder: MediaRecorder | null = null;
  let mediaStream: MediaStream | null = null;
  let audioCtx: AudioContext | null = null;
  let sourceNode: MediaStreamAudioSourceNode | null = null;
  let processorNode: ScriptProcessorNode | null = null;
  let recordedChunks: Blob[] = [];
  let pcmChunks: Float32Array[] = [];
  let sampleRate = 16000;
  let startedAtMs = 0;
  let lastObjectUrl: string | null = null;
  let startSessionId = 0;

  const revokeLastUrl = () => {
    if (lastObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(lastObjectUrl);
    }
    lastObjectUrl = null;
  };

  const cleanupCaptureResources = () => {
    try {
      processorNode?.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    try {
      sourceNode?.disconnect();
    } catch {
      // Ignore cleanup errors
    }
    processorNode = null;
    sourceNode = null;

    if (audioCtx) {
      void audioCtx.close().catch(() => {});
      audioCtx = null;
    }

    if (mediaStream) {
      for (const track of mediaStream.getTracks()) {
        track.stop();
      }
      mediaStream = null;
    }

    mediaRecorder = null;
  };

  return {
    get isSupported() {
      return isSupported;
    },

    async start() {
      const sessionId = ++startSessionId;
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try {
          mediaRecorder.stop();
        } catch {
          // Ignore stop errors before starting a fresh session
        }
      }
      cleanupCaptureResources();
      revokeLastUrl();
      recordedChunks = [];
      pcmChunks = [];

      if (!isSupported || !navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone recording is not supported in this browser');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (sessionId !== startSessionId) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      let localCtx: AudioContext | null = null;
      const AudioCtx = getAudioContextConstructor();
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          localCtx = ctx;
          if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            await ctx.resume().catch(() => {});
          }
        } catch {
          if (localCtx) {
            void localCtx.close().catch(() => {});
            localCtx = null;
          }
        }
      }

      if (sessionId !== startSessionId) {
        if (localCtx) {
          void localCtx.close().catch(() => {});
        }
        for (const track of stream.getTracks()) {
          track.stop();
        }
        return;
      }

      mediaStream = stream;
      audioCtx = localCtx;
      sampleRate = localCtx?.sampleRate || 16000;
      startedAtMs = Date.now();

      try {
        const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
        const supportedMime =
          typeof MediaRecorder.isTypeSupported === 'function'
            ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
            : undefined;

        const recorder = supportedMime
          ? new MediaRecorder(stream, { mimeType: supportedMime })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
          }
        };

        mediaRecorder = recorder;

        // Capture raw PCM in transient RAM for deterministic RMS VAD scoring.
        if (
          localCtx &&
          typeof localCtx.createMediaStreamSource === 'function' &&
          typeof localCtx.createScriptProcessor === 'function'
        ) {
          try {
            sourceNode = localCtx.createMediaStreamSource(stream);
            processorNode = localCtx.createScriptProcessor(1024, 1, 1);
            processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
              const input = event.inputBuffer.getChannelData(0);
              pcmChunks.push(new Float32Array(input));
            };
            sourceNode.connect(processorNode);
            processorNode.connect(localCtx.destination);
          } catch {
            // Proceed with MediaRecorder-only capture if WebAudio metering fails.
          }
        }

        recorder.start();
      } catch (err) {
        cleanupCaptureResources();
        recordedChunks = [];
        pcmChunks = [];
        throw err;
      }
    },

    async stop() {
      startSessionId += 1;
      if (!mediaRecorder) {
        return {
          activeMs: 0,
          meetsThreshold: false,
          durationMs: 0,
          hasEcho: Boolean(lastObjectUrl),
        };
      }

      const recorder = mediaRecorder;
      const durationMs = Math.max(0, Date.now() - startedAtMs);

      await new Promise<void>((resolve) => {
        if (recorder.state === 'inactive') {
          resolve();
          return;
        }
        let settled = false;
        let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (fallbackTimer !== undefined) {
            clearTimeout(fallbackTimer);
            fallbackTimer = undefined;
          }
          resolve();
        };

        fallbackTimer = setTimeout(finish, 750);
        const prevOnStop = recorder.onstop;
        recorder.onstop = (ev: Event) => {
          prevOnStop?.call(recorder, ev);
          finish();
        };

        try {
          recorder.stop();
        } catch {
          finish();
        }
      });

      const pcmSnapshot = mergeFloat32Chunks(pcmChunks);
      pcmChunks = [];

      const activeMs = analyzeVoiceActivityMs(pcmSnapshot, sampleRate);
      const mimeType = recorder.mimeType || 'audio/webm';
      const blob = new Blob(recordedChunks, { type: mimeType });
      recordedChunks = [];

      if (blob.size > 0 && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        revokeLastUrl();
        lastObjectUrl = URL.createObjectURL(blob);
      }

      cleanupCaptureResources();

      return {
        activeMs,
        meetsThreshold: meetsOralVadThreshold(activeMs),
        durationMs,
        hasEcho: Boolean(lastObjectUrl),
      };
    },

    async playLastEcho() {
      if (!lastObjectUrl || typeof Audio === 'undefined') {
        return false;
      }
      try {
        const audio = new Audio(lastObjectUrl);
        await Promise.resolve(audio.play());
        return true;
      } catch {
        return false;
      }
    },

    dispose() {
      startSessionId += 1;
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try {
          mediaRecorder.stop();
        } catch {
          // Ignore stop errors during teardown
        }
      }
      cleanupCaptureResources();
      recordedChunks = [];
      pcmChunks = [];
      revokeLastUrl();
    },
  };
}
