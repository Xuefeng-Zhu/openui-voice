#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { Kitchen, question } from "./kitchen.js";
import { nodeOutput } from "./node.js";
import { Voice } from "./voice.js";
import { live } from "./live.js";

const [, , command, ...prompt] = process.argv;
const output = nodeOutput();
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
const kitchen = new Kitchen(
  readFileSync(new URL("./kitchen.sse", import.meta.url), "utf8"),
  output,
  process.stdin.isTTY ? 65 : 0,
);
let voice: Voice | undefined;
async function flush() {
  await new Promise((r) => setImmediate(r));
  // Interactive input stays live during playback.
  if (!process.stdin.isTTY) await (voice ?? kitchen.voice)?.queue.drain();
}
async function run() {
  const lines = input[Symbol.asyncIterator]();
  if (command === "demo") {
    console.log("You · " + question);
    await kitchen.start();
  } else if (command === "live" && process.env.OPENUI_ENDPOINT && process.env.OPENUI_MODEL) {
    voice = new Voice({ output, onAction: (e) => console.log(e.humanFriendlyMessage || e.type) });
    await live(
      voice,
      prompt.join(" ") || question,
      process.env.OPENUI_ENDPOINT,
      process.env.OPENUI_MODEL,
      process.env.OPENUI_API_KEY,
    );
  } else {
    console.log(
      "Run openui-voice demo, or set OPENUI_ENDPOINT and OPENUI_MODEL and run openui-voice live [question].",
    );
    return;
  }
  await flush();
  while (true) {
    const { value, done } = await lines.next();
    if (done || value.trim() === "exit") break;
    if (value.trim()) await (voice ?? kitchen).respond(value);
    await flush();
  }
}
try {
  await run();
} catch {
  console.log("Unable to run this session. Check endpoint and model settings.");
  process.exitCode = 1;
} finally {
  input.close();
  voice?.dispose();
  kitchen.dispose();
}
