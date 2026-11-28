/**
 * Single Non-Overlapping Audio Controller
 * Ensures that all audio playback (Briefing, Q&A, Replay, Fallback) goes through one shared controller.
 * Any new play request strictly aborts in-flight fetches, stops any active audio/speech,
 * and increments a monotonic token so stale callbacks are safely discarded.
 */

class SharedAudioController {
  private currentAudio: HTMLAudioElement | null = null;
  private currentAbortController: AbortController | null = null;
  private playbackToken: number = 0;
  private isBrowser: boolean = typeof window !== "undefined";

  /**
   * Stop all active playback, cancel speech synthesis, abort in-flight TTS fetches,
   * and increment the token. Returns the new token.
   */
  public stopAll(): number {
    this.playbackToken++;
    const token = this.playbackToken;

    // 1. Abort any in-flight TTS or network fetch
    if (this.currentAbortController) {
      try {
        this.currentAbortController.abort();
      } catch {}
      this.currentAbortController = null;
    }

    // 2. Pause and completely reset active HTMLAudioElement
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

    // 3. Immediately cancel browser speech synthesis
    if (this.isBrowser && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }

    return token;
  }

  /**
   * Returns a new AbortSignal tied to the current playback session
   */
  public createAbortSignal(): AbortSignal {
    this.currentAbortController = new AbortController();
    return this.currentAbortController.signal;
  }

  /**
   * Check whether a token is still the latest active token
   */
  public isCurrentToken(token: number): boolean {
    return this.playbackToken === token;
  }

  public getToken(): number {
    return this.playbackToken;
  }

  /**
   * Play an audio URL (e.g. TTS clip endpoint). Fallback to speech synthesis if audio fails.
   */
  public playClip(
    url: string,
    fallbackText?: string,
    options?: {
      playbackRate?: number;
      onStart?: () => void;
      onEnded?: () => void;
      onError?: () => void;
    }
  ): number {
    const token = this.stopAll();

    if (!this.isBrowser) return token;

    const audio = new Audio();
    this.currentAudio = audio;
    audio.playbackRate = options?.playbackRate || 1.0;

    audio.onended = () => {
      if (this.isCurrentToken(token)) {
        options?.onEnded?.();
      }
    };

    audio.onerror = () => {
      if (this.isCurrentToken(token)) {
        if (fallbackText) {
          this.playSpeech(fallbackText, { ...options, token });
        } else {
          options?.onError?.();
        }
      }
    };

    audio.src = url;
    audio
      .play()
      .then(() => {
        if (this.isCurrentToken(token)) {
          options?.onStart?.();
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
            options?.onError?.();
          }
        }
      });

    return token;
  }

  /**
   * Play text using browser speech synthesis with token protection
   */
  public playSpeech(
    text: string,
    options?: {
      token?: number;
      playbackRate?: number;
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
      if (this.isCurrentToken(token)) {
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
