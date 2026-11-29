/**
 * Single Non-Overlapping Web Audio Controller
 * - Uses one shared AudioContext with sample-accurate timeline scheduling
 * - Pre-decodes paragraph n+1's AudioBuffer while paragraph n is playing
 * - Schedules nextSource.start(currentEndTime + 0.45) directly on AudioContext timeline
 * - Applies an 8 ms GainNode fade-in and fade-out per clip (zero breaks inside a paragraph)
 * - Smooth Demo Mode browser speechSynthesis fallback with Chrome 10s keep-alive timer
 * - Monotonic playbackToken prevents any overlapping audio on rapid clicks
 */

const CLIP_FADE_SEC = 0.008; // 8 ms fade-in & fade-out per clip
export const INTER_PARAGRAPH_GAP_SEC = 0.45; // 450 ms silence between paragraphs
export const INTER_PARAGRAPH_GAP_MS = 450;

interface ScheduledEntry {
  url: string;
  source: AudioBufferSourceNode;
  gainNode: GainNode;
  startTime: number;
  endTime: number;
  token: number;
  onStart?: () => void;
  onEnded?: () => void;
}

class SharedAudioController {
  private audioCtx: AudioContext | null = null;
  private currentSource: AudioBufferSourceNode | null = null;
  private currentGain: GainNode | null = null;
  private currentEndTime: number = 0;
  private currentPlaybackRate: number = 1.0;

  private scheduledNext: ScheduledEntry | null = null;
  private scheduledStartTimer: ReturnType<typeof setTimeout> | null = null;
  private chromeKeepAliveTimer: ReturnType<typeof setInterval> | null = null;
  private gapTimer: ReturnType<typeof setTimeout> | null = null;

  private currentAudio: HTMLAudioElement | null = null;
  private currentAbortController: AbortController | null = null;
  private playbackToken: number = 0;
  private isBrowser: boolean = typeof window !== "undefined";

  private prefetchedBytes = new Map<string, ArrayBuffer>();
  private decodedBuffers = new Map<string, AudioBuffer>();
  private inFlightPrefetches = new Map<string, Promise<AudioBuffer | null>>();

  private getAudioContext(): AudioContext | null {
    if (!this.isBrowser) return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.audioCtx || this.audioCtx.state === "closed") {
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  private clearChromeKeepAlive(): void {
    if (this.chromeKeepAliveTimer) {
      clearInterval(this.chromeKeepAliveTimer);
      this.chromeKeepAliveTimer = null;
    }
  }

  private clearScheduledNext(): void {
    if (this.scheduledStartTimer) {
      clearTimeout(this.scheduledStartTimer);
      this.scheduledStartTimer = null;
    }
    if (this.scheduledNext) {
      try {
        this.scheduledNext.source.onended = null;
        this.scheduledNext.source.stop();
        this.scheduledNext.source.disconnect();
      } catch {}
      try {
        this.scheduledNext.gainNode.disconnect();
      } catch {}
      this.scheduledNext = null;
    }
  }

  /**
   * Stop all active and scheduled playback, clear timers, cancel speech synthesis,
   * abort in-flight TTS fetches, and increment the token.
   */
  public stopAll(): number {
    this.playbackToken++;
    const token = this.playbackToken;

    this.clearChromeKeepAlive();
    this.clearScheduledNext();
    this.currentEndTime = 0;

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

  public setPlaybackRate(rate: number): void {
    this.currentPlaybackRate = rate;
    if (this.currentSource) {
      try {
        this.currentSource.playbackRate.value = rate;
      } catch {}
    }
    if (this.scheduledNext) {
      // Rate change invalidates pre-computed endTime alignment; cancel scheduled future node cleanly
      this.clearScheduledNext();
    }
    if (this.currentAudio) {
      try {
        this.currentAudio.playbackRate = rate;
      } catch {}
    }
  }

  /**
   * Prefetch and pre-decode an audio clip into an AudioBuffer while another clip is playing.
   */
  public async prefetchClip(url: string): Promise<AudioBuffer | null> {
    if (!this.isBrowser || !url) return null;

    const decoded = this.decodedBuffers.get(url);
    if (decoded) return decoded;

    const existing = this.inFlightPrefetches.get(url);
    if (existing) return existing;

    const promise = (async () => {
      try {
        let bytes = this.prefetchedBytes.get(url);
        if (!bytes) {
          const res = await fetch(url);
          if (!res.ok) return null;
          bytes = await res.arrayBuffer();
          if (this.prefetchedBytes.size >= 24) {
            const oldest = this.prefetchedBytes.keys().next().value;
            if (oldest) this.prefetchedBytes.delete(oldest);
          }
          this.prefetchedBytes.set(url, bytes);
        }

        const ctx = this.getAudioContext();
        if (!ctx) return null;

        const audioBuffer = await ctx.decodeAudioData(bytes.slice(0));
        if (this.decodedBuffers.size >= 24) {
          const oldest = this.decodedBuffers.keys().next().value;
          if (oldest) this.decodedBuffers.delete(oldest);
        }
        this.decodedBuffers.set(url, audioBuffer);
        return audioBuffer;
      } catch {
        return null;
      } finally {
        this.inFlightPrefetches.delete(url);
      }
    })();

    this.inFlightPrefetches.set(url, promise);
    return promise;
  }

  private createFadedNode(
    ctx: AudioContext,
    audioBuffer: AudioBuffer,
    startTime: number,
    rate: number
  ): { source: AudioBufferSourceNode; gainNode: GainNode; endTime: number } {
    const source = ctx.createBufferSource();
    const gainNode = ctx.createGain();
    source.buffer = audioBuffer;
    source.playbackRate.value = rate;

    const duration = Math.max(0.02, audioBuffer.duration / rate);
    const fade = Math.min(CLIP_FADE_SEC, duration / 4);
    const endTime = startTime + duration;

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(1.0, startTime + fade);
    if (duration > fade * 2) {
      gainNode.gain.setValueAtTime(1.0, endTime - fade);
    }
    gainNode.gain.linearRampToValueAtTime(0.0001, endTime);

    source.connect(gainNode);
    gainNode.connect(ctx.destination);

    return { source, gainNode, endTime };
  }

  /**
   * Schedule paragraph n+1 directly on the AudioContext timeline at (currentEndTime + 0.45s)
   * while paragraph n is still playing.
   */
  public async scheduleNextClip(
    url: string,
    options?: {
      gapSec?: number;
      playbackRate?: number;
      onStart?: () => void;
      onEnded?: () => void;
    }
  ): Promise<boolean> {
    if (!this.isBrowser || !url) return false;
    const token = this.playbackToken;
    const ctx = this.getAudioContext();
    if (!ctx || this.currentEndTime <= 0 || !this.currentSource) return false;

    const audioBuffer = await this.prefetchClip(url);
    if (!audioBuffer || !this.isCurrentToken(token) || !this.currentSource) return false;

    // Avoid scheduling duplicate if already scheduled for same URL
    if (this.scheduledNext && this.scheduledNext.url === url) return true;
    this.clearScheduledNext();

    const rate = options?.playbackRate || this.currentPlaybackRate || 1.0;
    const gapSec = options?.gapSec ?? INTER_PARAGRAPH_GAP_SEC;
    const startTime = Math.max(ctx.currentTime + 0.02, this.currentEndTime + gapSec);

    const { source, gainNode, endTime } = this.createFadedNode(ctx, audioBuffer, startTime, rate);

    const entry: ScheduledEntry = {
      url,
      source,
      gainNode,
      startTime,
      endTime,
      token,
      onStart: options?.onStart,
      onEnded: options?.onEnded,
    };
    this.scheduledNext = entry;

    source.onended = () => {
      if (this.currentSource === source) {
        this.currentSource = null;
      }
      try {
        gainNode.disconnect();
      } catch {}
      if (this.isCurrentToken(token)) {
        entry.onEnded?.();
      }
    };

    const msUntilStart = Math.max(0, (startTime - ctx.currentTime) * 1000);
    this.scheduledStartTimer = setTimeout(() => {
      this.scheduledStartTimer = null;
      if (!this.isCurrentToken(token) || this.scheduledNext !== entry) return;
      this.currentSource = entry.source;
      this.currentGain = entry.gainNode;
      this.currentEndTime = entry.endTime;
      this.scheduledNext = null;
      entry.onStart?.();
    }, msUntilStart);

    source.start(startTime);
    return true;
  }

  public hasScheduledClip(url: string): boolean {
    return Boolean(this.scheduledNext && this.scheduledNext.url === url);
  }

  /**
   * Play an audio URL via shared Web Audio AudioContext with 8 ms fade-in/out.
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
    this.currentPlaybackRate = rate;

    const loadBuffer = async (): Promise<AudioBuffer> => {
      const cachedDecoded = this.decodedBuffers.get(url);
      if (cachedDecoded) return cachedDecoded;

      let bytes = this.prefetchedBytes.get(url);
      if (!bytes) {
        const res = await fetch(url, { signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        bytes = await res.arrayBuffer();
        if (this.prefetchedBytes.size < 24) {
          this.prefetchedBytes.set(url, bytes);
        }
      }
      const audioBuffer = await ctx.decodeAudioData(bytes.slice(0));
      if (this.decodedBuffers.size < 24) {
        this.decodedBuffers.set(url, audioBuffer);
      }
      return audioBuffer;
    };

    loadBuffer()
      .then(async (audioBuffer) => {
        if (!this.isCurrentToken(token)) return;
        if (ctx.state === "suspended") {
          await ctx.resume();
        }
        if (!this.isCurrentToken(token)) return;

        const startTime = ctx.currentTime + 0.01;
        const { source, gainNode, endTime } = this.createFadedNode(
          ctx,
          audioBuffer,
          startTime,
          rate
        );

        this.currentSource = source;
        this.currentGain = gainNode;
        this.currentEndTime = endTime;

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
          if (!this.isCurrentToken(token)) return;

          // If next paragraph was already sample-accurately scheduled on AudioContext, let its timer drive UI transition
          if (this.scheduledNext) return;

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
   * Smooth Demo Mode fallback: speaks full paragraph as one utterance
   * with warmest available female English voice + Chrome 10s keep-alive timer.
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

    this.clearChromeKeepAlive();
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
      if (!this.isCurrentToken(token)) return;

      // Chrome pauses/cuts off speechSynthesis utterances > ~15s unless nudged every 10s
      this.clearChromeKeepAlive();
      this.chromeKeepAliveTimer = setInterval(() => {
        if (!this.isCurrentToken(token) || !("speechSynthesis" in window)) {
          this.clearChromeKeepAlive();
          return;
        }
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          try {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          } catch {}
        }
      }, 10000);

      options?.onStart?.();
    };

    utterance.onend = () => {
      this.clearChromeKeepAlive();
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
      this.clearChromeKeepAlive();
      if (this.isCurrentToken(token)) {
        options?.onError?.();
      }
    };

    window.speechSynthesis.speak(utterance);
    return token;
  }
}

export const sharedAudioController = new SharedAudioController();
