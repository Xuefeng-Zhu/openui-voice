import { spawn } from "node:child_process";
import type { SpeechOutput } from "./io.js";

export function nodeOutput(
  write: (s: string) => void = console.log,
  key = process.env.MISTRAL_API_KEY,
): SpeechOutput {
  let enabled = !!key;
  return {
    async speak(text, signal, cue) {
      if (cue && process.stdout.isTTY) process.stdout.write("\x07");
      if (!text) return;
      write(text);
      if (!enabled) return;
      try {
        const response = await fetch("https://api.mistral.ai/v1/audio/speech", {
          method: "POST",
          headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "voxtral-mini-tts-2603",
            voice_id: "en_paul_confident",
            input: text,
            response_format: "wav",
          }),
          signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]),
        });
        if (!response.ok) throw Error();
        const { audio_data } = (await response.json()) as { audio_data: string };
        if (signal.aborted) return;
        await new Promise<void>((resolve, reject) => {
          const player = spawn("ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet", "-i", "pipe:0"], {
            signal,
            stdio: ["pipe", "ignore", "ignore"],
          });
          player.on("error", reject);
          player.on("close", (code) => (code === 0 ? resolve() : reject()));
          player.stdin.on("error", reject);
          player.stdin.end(Buffer.from(audio_data, "base64"));
        });
      } catch {
        if (!signal.aborted) {
          enabled = false;
          write("Audio unavailable. Continuing with text.");
        }
      }
    },
  };
}
