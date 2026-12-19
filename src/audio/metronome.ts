/**
 * Lightweight Web Audio metronome click generator.
 */
export function playMetronomeBeat(
  context: AudioContext | null,
  isAccent: boolean,
  volume: number = 0.5,
): void {
  if (!context || context.state !== 'running') return;
  const now = context.currentTime;
  const osc = context.createOscillator();
  const gain = context.createGain();

  osc.type = 'triangle';
  osc.frequency.setValueAtTime(isAccent ? 1280 : 880, now);
  osc.frequency.exponentialRampToValueAtTime(isAccent ? 640 : 440, now + 0.035);

  const peak = Math.max(0.05, Math.min(1, volume)) * (isAccent ? 0.28 : 0.17);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);

  osc.connect(gain);
  gain.connect(context.destination);

  osc.start(now);
  osc.stop(now + 0.05);
}
