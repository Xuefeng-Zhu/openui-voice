import { defaultLibrary, defaultPromptOptions } from "./core/library.js";
import type { Voice } from "./voice.js";

// Optional OpenAI Chat Completions adapter. Keep credentials on the host.
export async function live(
  voice: Voice,
  question: string,
  endpoint: string,
  model: string,
  key?: string,
  signal?: AbortSignal,
) {
  const system =
    defaultLibrary.prompt(defaultPromptOptions) +
    "\nUse root = Stack([...]) first. Give each statement its own line. Never redefine a statement. Output only OpenUI Lang, no fences.";
  const response = await fetch(endpoint, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: "system", content: system },
        { role: "user", content: question },
      ],
    }),
  });
  if (!response.ok || !response.body) throw Error("Chat request failed");
  let buffer = "",
    tail = "";
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      buffer += value ?? "";
      const lines = buffer.split(/\r?\n/);
      buffer = done ? "" : lines.pop()!;
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]") return voice.end(tail);
        tail += JSON.parse(data).choices?.[0]?.delta?.content ?? "";
        // Only checkpoint a complete line on explicitly append-only feeds.
        const last = tail.lastIndexOf("\n") + 1;
        if (last && process.env.OPENUI_APPEND_ONLY === "1") {
          voice.push(tail.slice(0, last), true);
          tail = tail.slice(last);
        }
      }
      if (done) return voice.end(tail);
    }
  } finally {
    await reader.cancel();
  }
}
