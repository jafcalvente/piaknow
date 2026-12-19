import { CacheStorage, SplendidGrandPiano } from 'smplr';
import type { AudioStatus } from '../types/music';

interface ActiveVoice {
  stop: () => void;
}

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Polyphonic piano audio engine backed by `smplr` SplendidGrandPiano (sampled Steinway)
 * with CacheStorage caching and a warm Web Audio polyphonic fallback synth while samples
 * load or when offline.
 */
export class PianoAudioEngine {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private piano: SplendidGrandPiano | null = null;
  private status: AudioStatus = 'idle';
  private volume = 0.8;
  private activeVoices = new Map<number, ActiveVoice[]>();
  private loadingPromise: Promise<void> | null = null;
  private statusListeners = new Set<(status: AudioStatus) => void>();

  onStatusChange(listener: (status: AudioStatus) => void): () => void {
    this.statusListeners.add(listener);
    listener(this.status);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(next: AudioStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const l of this.statusListeners) {
      l(next);
    }
  }

  getStatus(): AudioStatus {
    return this.status;
  }

  getAudioContext(): AudioContext | null {
    return this.context;
  }

  setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.context) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.015);
    }
  }

  async ensureReady(): Promise<void> {
    if (!this.context) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.setStatus('fallback');
        return;
      }
      this.context = new AudioCtx();
      this.masterGain = this.context.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.context.destination);
    }

    if (this.context.state === 'suspended') {
      try {
        await this.context.resume();
      } catch {
        // Ignore if blocked outside user gesture
      }
    }

    if (this.piano && this.status === 'ready') return;
    if (this.loadingPromise) return this.loadingPromise;

    this.setStatus('loading');

    this.loadingPromise = (async () => {
      try {
        const storage =
          typeof caches !== 'undefined' ? new CacheStorage('piaknow-samples-v1') : undefined;
        const sampled = new SplendidGrandPiano(this.context!, {
          destination: this.masterGain!,
          storage,
          decayTime: 0.45,
          velocity: 92,
        });
        await sampled.load;
        this.piano = sampled;
        this.setStatus('ready');
      } catch {
        this.piano = null;
        this.setStatus('fallback');
      } finally {
        this.loadingPromise = null;
      }
    })();

    // Do not block callers from playing immediately with the fallback synth
    void this.loadingPromise;
  }

  private playFallbackNote(midi: number, velocity: number, durationSec?: number): ActiveVoice {
    const ctx = this.context!;
    const dest = this.masterGain!;
    const now = ctx.currentTime;
    const freq = midiToFrequency(midi);
    const velGain = Math.max(0.08, Math.min(1, velocity / 127)) * 0.28;

    const oscFundamental = ctx.createOscillator();
    oscFundamental.type = 'triangle';
    oscFundamental.frequency.setValueAtTime(freq, now);

    const oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'sine';
    oscHarmonic.frequency.setValueAtTime(freq * 2, now);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.setValueAtTime(0.22, now);
    harmonicGain.gain.exponentialRampToValueAtTime(0.03, now + 0.8);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const brightness = 1200 + velGain * 9000 + Math.max(0, 72 - midi) * 18;
    filter.frequency.setValueAtTime(Math.min(8000, brightness), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 2.2), now + 1.8);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(velGain, now + 0.008);
    env.gain.exponentialRampToValueAtTime(velGain * 0.42, now + 0.28);
    env.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);

    oscFundamental.connect(filter);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(env);
    env.connect(dest);

    oscFundamental.start(now);
    oscHarmonic.start(now);

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      try {
        env.gain.cancelScheduledValues(t);
        env.gain.setValueAtTime(Math.max(0.0001, env.gain.value), t);
        env.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
        oscFundamental.stop(t + 0.16);
        oscHarmonic.stop(t + 0.16);
      } catch {
        // Already stopped
      }
    };

    if (durationSec && durationSec > 0) {
      window.setTimeout(stop, Math.max(80, durationSec * 1000));
    }

    return { stop };
  }

  noteOn(midi: number, velocity: number = 90): void {
    if (!this.context || !this.masterGain) {
      void this.ensureReady().then(() => {
        if (this.context && this.masterGain) {
          this.noteOn(midi, velocity);
        }
      });
      return;
    }

    if (this.context.state === 'suspended') {
      void this.context.resume();
    }

    let voice: ActiveVoice;
    if (this.piano && this.status === 'ready') {
      const stopFn = this.piano.start({
        note: midi,
        velocity: Math.max(1, Math.min(127, Math.round(velocity))),
        time: this.context.currentTime,
      });
      voice = {
        stop: () => {
          try {
            stopFn();
          } catch {
            // Ignore double-stop
          }
        },
      };
    } else {
      voice = this.playFallbackNote(midi, velocity);
    }

    const list = this.activeVoices.get(midi) ?? [];
    list.push(voice);
    this.activeVoices.set(midi, list);
  }

  noteOff(midi: number): void {
    const list = this.activeVoices.get(midi);
    if (!list || list.length === 0) return;
    const voice = list.shift();
    voice?.stop();
    if (list.length === 0) {
      this.activeVoices.delete(midi);
    }
  }

  playNote(midi: number, durationSec: number, velocity: number = 88): void {
    if (!this.context || !this.masterGain) {
      void this.ensureReady();
      return;
    }
    if (this.context.state === 'suspended') {
      void this.context.resume();
    }

    const safeDur = Math.max(0.06, Math.min(12, durationSec));
    if (this.piano && this.status === 'ready') {
      try {
        this.piano.start({
          note: midi,
          velocity: Math.max(1, Math.min(127, Math.round(velocity))),
          time: this.context.currentTime,
          duration: safeDur,
        });
      } catch {
        this.playFallbackNote(midi, velocity, safeDur);
      }
    } else {
      this.playFallbackNote(midi, velocity, safeDur);
    }
  }

  stopAll(): void {
    for (const voices of this.activeVoices.values()) {
      for (const v of voices) v.stop();
    }
    this.activeVoices.clear();
    if (this.piano && this.status === 'ready') {
      try {
        this.piano.stop();
      } catch {
        // Ignore
      }
    }
  }
}

export const pianoAudio = new PianoAudioEngine();
