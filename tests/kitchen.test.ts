import { it, expect, vi } from "vitest";
import { Kitchen } from "../src/kitchen.js";
import { readFileSync } from "node:fs";
it("cooks by voice, retries pantry and only speaks the mutation delta", async () => {
  const lines: string[] = [];
  const k = new Kitchen(readFileSync("demo/kitchen.sse", "utf8"), {
    speak(t) {
      if (t) lines.push(t);
    },
  });
  async function turn(input: string, expected: RegExp) {
    if (input) await k.respond(input);
    else await k.start();
    await new Promise((r) => setTimeout(r, 5));
    await k.voice?.queue.drain();
    const spoken = lines.splice(0).join(" ");
    expect(spoken).not.toMatch(/Unsupported|No readable/);
    expect(spoken).toMatch(expected);
  }
  await turn("", /Lemon chicken pilaf.*Ginger chicken rice.*Say/);
  await turn("the second one", /ginger.*servings/);
  await turn("0", /at least 1/);
  await turn("two", /Timer/);
  await turn("go back", /servings/);
  await turn("3", /Timer/);
  await turn("skip", /Start cooking/);
  await turn("review", /3.*skipped/);
  await turn("start cooking", /confirm/);
  await turn("confirm", /Cooking for 3.*Check pantry/);
  await turn("check pantry", /Loading.*failed.*retry/);
  await turn("retry", /Pantry checked.*ginger.*Add to shopping list/);
  await turn("add to shopping list", /^(Loading. )?Shopping list updated. Added ginger.$/);
  expect([...k.shopping]).toEqual(["ginger"]);
  k.dispose();
});

it("starts the lemon recipe timer only after confirmation", async () => {
  vi.useFakeTimers();
  const k = new Kitchen(readFileSync("demo/kitchen.sse", "utf8"), { speak() {} });
  try {
    await k.start();
    for (const answer of ["lemon", "two", "91"]) await k.respond(answer);
    expect(k.voice?.promptField).toBe("minutes");
    await k.respond("1");
    await k.respond("start cooking");
    await vi.advanceTimersByTimeAsync(60000);
    expect(k.voice?.transcript.at(-1)).toMatch(/confirm/);
    await k.respond("confirm");
    expect(k.voice?.transcript.join(" ")).toContain("with lemon");
    await vi.advanceTimersByTimeAsync(60000);
    expect(k.voice?.transcript.at(-1)).toMatch(/Time is up/);
  } finally {
    k.dispose();
    vi.useRealTimers();
  }
});
