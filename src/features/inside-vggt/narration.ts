/*
 * Narration for the "Play the data flow" walkthrough.
 *
 * For each step we first try a recorded clip at
 *   public/audio/inside-vggt/step-01.mp3 … step-11.mp3
 * If that clip is missing, we fall back to the browser's built-in voice (Web Speech API)
 * reading the step's script, so the walkthrough always has sound.
 */

export const STEP_COUNT_PAD = 2;

export function clipUrl(stepIndex: number): string {
  const n = String(stepIndex + 1).padStart(STEP_COUNT_PAD, '0');
  return `${import.meta.env.BASE_URL}audio/inside-vggt/step-${n}.mp3`;
}

/** Resolves when `ms` passes or the signal aborts. */
export function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const t = window.setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { window.clearTimeout(t); resolve(); }, { once: true });
  });
}

/** Plays a recorded clip. Resolves `true` if it played (or was stopped), `false` if it could not load. */
export function playClip(src: string, signal: AbortSignal, onStart?: (audio: HTMLAudioElement) => void): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted || typeof Audio === 'undefined') return resolve(false);
    const audio = new Audio(src);
    onStart?.(audio);
    let done = false;
    const finish = (ok: boolean) => { if (!done) { done = true; resolve(ok); } };
    audio.addEventListener('ended', () => finish(true));
    audio.addEventListener('error', () => finish(false));
    signal.addEventListener('abort', () => { audio.pause(); finish(true); }, { once: true });
    const played = audio.play();
    if (played && typeof played.catch === 'function') played.catch(() => finish(false));
  });
}

export function speechAvailable(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Reads text with the browser voice. Resolves when finished, stopped, or if speech is unavailable. */
export function speak(text: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted || !speechAvailable()) return resolve();
    const synth = window.speechSynthesis;
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1;
    u.pitch = 1;
    const english = synth.getVoices().find((v) => v.lang.startsWith('en') && /natural|google|samantha|aria|jenny/i.test(v.name))
      ?? synth.getVoices().find((v) => v.lang.startsWith('en'));
    if (english) u.voice = english;
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    u.onend = finish;
    u.onerror = finish;
    signal.addEventListener('abort', () => { synth.cancel(); finish(); }, { once: true });
    synth.cancel();
    synth.speak(u);
  });
}

export function stopAllSpeech(): void {
  if (speechAvailable()) window.speechSynthesis.cancel();
}
