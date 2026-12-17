import type { SpeechInput, SpeechOutput } from "./io.js";

export function browserOutput(boundary?: (text: string, index: number) => void): SpeechOutput {
  const audio = typeof AudioContext !== "undefined" ? new AudioContext() : undefined;
  return {
    async speak(text, signal, cue) {
      if (cue && audio) {
        void audio.resume().catch(() => {});
        const tone = audio.createOscillator(),
          gain = audio.createGain();
        tone.frequency.value = cue === "card" ? 660 : 440;
        gain.gain.value = 0.09;
        gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.11);
        tone.connect(gain).connect(audio.destination);
        tone.start();
        tone.stop(audio.currentTime + 0.12);
        await new Promise((resolve) => setTimeout(resolve, 125));
      }
      if (!text || signal.aborted || !globalThis.speechSynthesis) return;
      return new Promise<void>((resolve, reject) => {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.onboundary = (event) => {
          if (!signal.aborted) boundary?.(text, event.charIndex);
        };
        function cancel() {
          resolve();
          speechSynthesis.cancel();
        }
        signal.addEventListener("abort", cancel, { once: true });
        u.onend = () => {
          signal.removeEventListener("abort", cancel);
          resolve();
        };
        u.onerror = () => {
          signal.removeEventListener("abort", cancel);
          reject();
        };
        speechSynthesis.speak(u);
      });
    },
  };
}
interface Recognition {
  lang: string;
  continuous: boolean;
  onspeechstart: () => void;
  onresult: (event: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  abort(): void;
}
export function microphone(onStop: (message: string) => void = () => {}): SpeechInput | undefined {
  type Constructor = new () => Recognition;
  const w = globalThis as { SpeechRecognition?: Constructor; webkitSpeechRecognition?: Constructor };
  const Recognizer = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Recognizer) return;
  return {
    start(receive, interrupt) {
      const r = new Recognizer();
      r.continuous = true;
      r.lang = "en-US";
      r.onspeechstart = interrupt;
      r.onresult = (e) => receive(e.results[e.resultIndex][0].transcript.trim());
      let error = "";
      r.onerror = (e) => {
        error = e.error;
      };
      r.onend = () => onStop(error);
      r.start();
      return () => {
        r.onend = () => {};
        r.abort();
      };
    },
  };
}
