/**
 * Single Non-Overlapping Web Audio Controller
 * Ensures all audio playback (Briefing paragraphs, Q&A, Replay, Fallback) goes through one shared AudioContext.
 * - Uses one AudioContext with scheduled AudioBufferSourceNode + GainNode playback
 * - Applies an 8 ms fade-in and 8 ms fade-out per clip to eliminate boundary clicks/buzz
 * - Supports prefetching paragraph n+1 into an in-memory clip buffer cache
 * - Enforces 450 ms of silence between paragraphs when requested (zero gaps inside a paragraph)
 * - Increments a monotonic token on stopAll() so repeated clicks never overlap
 */

const CLIP_FADE_SEC = 0.008; // 8 ms fade-in & fade-out per clip
export const INTER_PARAGRAPH_GAP_MS = 450; // 450 ms silence between paragraphs

class SharedAudioController {
  private audioCtx: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentGain: GainNode | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private currentAbortController: AbortController | null = null;
  private gapTimer: ReturnType<typeof setTimeout> | null = null;
  private playbackToken: number = 0;
  private isBrowser: boolean = typeof window !== "undefined";
  private prefetchedBytes = new Map<string, ArrayBuffer>();
  private inFlightPrefetches = new Map<string, Promise<ArrayBuffer | null>>();

  private getAudioContext(): AudioContext | null {
    if (!this.isBrowser) return null;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx || this.audioCtx.state === "closed") {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Stop all active playback, clear gap timers, stop Web Audio nodes,
   * cancel browser speech synthesis, abort in-flight TTS fetches,
   * and increment the token. Returns the new token.
   */
  public stopAll(): number {
    this.playbackToken++;
    const token = this.playbackToken;

    if (this.gapTimer) {
      clearTimeout(this.gapTimer);
      this.gapTimer = null;
    }

    if (this.currentAbortController) {
      try {
        this.currentAbortController.abort();
      } catch {}
      this.currentAbortController = null;
    }

    if (this.currentSource) {
      try {
        this.currentSource.onended = null;
        this.currentSource.stop();
        this.currentSource.disconnect();
      } catch {}
      this.currentSource = null;
    }

    if (this.currentGain) {
      try {
        this.currentGain.disconnect();
      } catch {}
      this.currentGain = null;
    }

    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
        this.currentAudio.src = "";
        this.currentAudio.onended = null;
        this.currentAudio.onerror = null;
      } catch {}
      this.currentAudio = null;
    }

    if (this.isBrowser && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    return token;
  }

  public createAbortSignal(): AbortSignal {
    this.currentAbortController = new AbortController();
    return this.currentAbortController.signal;
  }

  public isCurrentToken(token: number): boolean {
    return this.playbackToken === token;
  }

  public getToken(): number {
    return this.playbackToken;
  }

  /**
   * Dynamically adjust playback rate for the active clip.
   */
  public setPlaybackRate(rate: number): void {
    if (this.currentSource) {
      try {
        this.currentSource.playbackRate.value = rate;
      } catch {}
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.playbackRate = rate;
      } catch {}
    }
  }

  /**
   * Prefetch an audio clip into memory while another clip is playing.
   */
  public async prefetchClip(url: string): Promise<ArrayBuffer | null> {
    if (!this.isBrowser || !url) return null;
    const cached = this.prefetchedBytes.get(url);
    if (cached) return cached;

    const existing = this.inFlightPrefetches.get(url);
    if (existing) return existing;

    const promise = fetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const buf = await res.arrayBuffer();
        // Bound client prefetch cache to 20 entries
        if (this.prefetchedBytes.size >= 20) {
          const oldestKey = this.prefetchedBytes.keys().next().value;
          if (oldestKey) this.prefetchedBytes.delete(oldestKey);
        }
        this.prefetchedBytes.set(url, buf);
        return buf;
      })
      .catch(() => null)
      .finally(() => {
        this.inFlightPrefetches.delete(url);
      });

    this.inFlightPrefetches.set(url, promise);
    return promise;
  }

  /**
   * Play an audio URL via shared Web Audio AudioContext with 8 ms fade-in/out.
   * Optionally inserts interParagraphGapMs (450 ms) after clip completion before invoking onEnded.
   */
  public playClip(
    url: string,
    fallbackText?: string,
    options?: {
      playbackRate?: number;
      interParagraphGapMs?: number;
      onStart?: () => void;
      onEnded?: () => void;
      onError?: () => void;
    }
  ): number {
    const token = this.stopAll();
    if (!this.isBrowser) return token;

    const ctx = this.getAudioContext();
    if (!ctx) {
      return this.playClipLegacyAudio(url, fallbackText, { ...options, token });
    }

    const signal = this.createAbortSignal();
    const rate = options?.playbackRate || 1.0;

    const finishWithOptionalGap = () => {
      if (!this.isCurrentToken(token)) return;
      const gap = options?.interParagraphGapMs ?? 0;
      if (gap > 0) {
        this.gapTimer = setTimeout(() => {
          this.gapTimer = null;
          if (this.isCurrentToken(token)) {
            options?.onEnded?.();
          }
        }, gap);
      } else {
        options?.onEnded?.();
      }
    };

    const loadBytes = async (): Promise<ArrayBuffer> => {
      const cached = this.prefetchedBytes.get(url);
      if (cached) return cached.slice(0);
      const res = await fetch(url, { signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const arr = await res.arrayBuffer();
      if (this.prefetchedBytes.size < 20) {
        this.prefetchedBytes.set(url, arr);
      }
      return arr.slice(0);
    };

    loadBytes()
      .then(async (bytes) => {
        if (!this.isCurrentToken(token)) return;
        const audioBuffer = await ctx.decodeAudioData(bytes);
        if (!this.isCurrentToken(token)) return;

        if (ctx.state === "suspended") {
          await ctx.resume();
        }

        const source = ctx.createBufferSource();
        const gainNode = ctx.createGain();
        source.buffer = audioBuffer;
        source.playbackRate.value = rate;

        // 8 ms fade-in & fade-out envelope on GainNode
        const startTime = ctx.currentTime;
        const duration = Math.max(0.02, audioBuffer.duration / rate);
        const fade = Math.min(CLIP_FADE_SEC, duration / 4);

        gainNode.gain.setValueAtTime(0.0001, startTime);
        gainNode.gain.linearRampToValueAtTime(1.0, startTime + fade);
        if (duration > fade * 2) {
          gainNode.gain.setValueAtTime(1.0, startTime + duration - fade);
        }
        gainNode.gain.linearRampToValueAtTime(0.0001, startTime + duration);

        source.connect(gainNode);
        gainNode.connect(ctx.destination);

        this.currentSource = source;
        this.currentGain = gainNode;

        source.onended = () => {
          if (this.currentSource === source) {
            this.currentSource = null;
          }
          if (this.currentGain === gainNode) {
            try {
              gainNode.disconnect();
            } catch {}
            this.currentGain = null;
          }
          finishWithOptionalGap();
        };

        source.start(startTime);
        options?.onStart?.();
      })
      .catch((err) => {
        if (!this.isCurrentToken(token)) return;
        if (err?.name === "AbortError") return;

        if (fallbackText) {
          this.playSpeech(fallbackText, { ...options, token });
        } else {
          options?.onError?.();
        }
      });

    return token;
  }

  private playClipLegacyAudio(
    url: string,
    fallbackText: string | undefined,
    options: {
      token: number;
      playbackRate?: number;
      interParagraphGapMs?: number;
      onStart?: () => void;
      onEnded?: () => void;
      onError?: () => void;
    }
  ): number {
    const { token } = options;
    const audio = new Audio();
    this.currentAudio = audio;
    audio.playbackRate = options.playbackRate || 1.0;

    audio.onended = () => {
      if (!this.isCurrentToken(token)) return;
      const gap = options.interParagraphGapMs ?? 0;
      if (gap > 0) {
        this.gapTimer = setTimeout(() => {
          this.gapTimer = null;
          if (this.isCurrentToken(token)) options.onEnded?.();
        }, gap);
      } else {
        options.onEnded?.();
      }
    };

    audio.onerror = () => {
      if (this.isCurrentToken(token)) {
        if (fallbackText) {
          this.playSpeech(fallbackText, { ...options, token });
        } else {
          options.onError?.();
        }
      }
    };

    audio.src = url;
    audio
      .play()
      .then(() => {
        if (this.isCurrentToken(token)) {
          options.onStart?.();
        } else {
          try {
            audio.pause();
            audio.src = "";
          } catch {}
        }
      })
      .catch(() => {
        if (this.isCurrentToken(token)) {
          if (fallbackText) {
            this.playSpeech(fallbackText, { ...options, token });
          } else {
            options.onError?.();
          }
        }
      });

    return token;
  }

  /**
   * Play text using browser speech synthesis with token protection & optional 450 ms inter-paragraph silence
   */
  public playSpeech(
    text: string,
    options?: {
      token?: number;
      playbackRate?: number;
      interParagraphGapMs?: number;
      onStart?: () => void;
      onEnded?: () => void;
      onError?: () => void;
    }
  ): number {
    const token = options?.token ?? this.stopAll();

    if (!this.isBrowser || !("speechSynthesis" in window)) {
      return token;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.94 * (options?.playbackRate || 1.0);
    utterance.pitch = 1.02;
    utterance.lang = "en-IN";

    const voices = window.speechSynthesis.getVoices();
    const preferredVoices = [
      "Google UK English Female",
      "Samantha",
      "Veena",
      "Karen",
      "Moira",
      "Fiona",
      "Tessa",
    ];
    let femaleVoice = voices.find((v) =>
      preferredVoices.some((p) => v.name.toLowerCase().includes(p.toLowerCase()))
    );
    if (!femaleVoice) {
      femaleVoice = voices.find(
        (v) =>
          v.lang.startsWith("en") &&
          (v.name.toLowerCase().includes("female") || v.name.toLowerCase().includes("woman"))
      );
    }
    if (!femaleVoice) {
      femaleVoice = voices.find((v) => v.lang.startsWith("en"));
    }
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }

    utterance.onstart = () => {
      if (this.isCurrentToken(token)) {
        options?.onStart?.();
      }
    };

    utterance.onend = () => {
      if (!this.isCurrentToken(token)) return;
      const gap = options?.interParagraphGapMs ?? 0;
      if (gap > 0) {
        this.gapTimer = setTimeout(() => {
          this.gapTimer = null;
          if (this.isCurrentToken(token)) {
            options?.onEnded?.();
          }
        }, gap);
      } else {
        options?.onEnded?.();
      }
    };

    utterance.onerror = () => {
      if (this.isCurrentToken(token)) {
        options?.onError?.();
      }
    };

    window.speechSynthesis.speak(utterance);
    return token;
  }
}

export const sharedAudioController = new SharedAudioController();
