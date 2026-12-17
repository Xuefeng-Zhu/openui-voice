import { it, expect } from "vitest";
import { Voice } from "../../src/voice.js";
import { mergeStatements } from "../../src/core/patch.js";
import { cases, fixtureJSON, hasFixture, library, readFixture } from "./fixtures.js";
const programs = cases.filter((id) => !hasFixture(id, "validation.json"));
it.each(programs)("every prefix of %s", async (id) => {
  const input = hasFixture(id, "chunks.json")
    ? fixtureJSON<string[]>(id, "chunks.json").join("")
    : readFixture(id, "input.oui");
  const source = hasFixture(id, "patch.oui") ? mergeStatements(input, readFixture(id, "patch.oui")) : input;
  const batch = new Voice({ library }).end(source);
  const spoken: string[] = [];
  const stream = new Voice({
    library,
    output: {
      speak(text) {
        if (text) spoken.push(text);
      },
    },
  });
  // The producer may seal at statement boundaries only when IDs are unique.
  const ids = Array.from(source.matchAll(/^\s*(\$?\w+)\s*=(?!=)/gm), (m) => m[1]);
  const unique = new Set(ids).size === ids.length;
  for (let i = 0; i < source.length; i++) {
    const seal = unique && source[i] === "\n" && /^\s*\$?\w+\s*=(?!=)/.test(source.slice(i + 1));
    stream.push(source[i], seal);
    expect(stream.transcript).toEqual(batch.transcript.slice(0, stream.transcript.length));
  }
  stream.end();
  await stream.queue.drain();
  expect(spoken).toEqual(batch.transcript);
  stream.dispose();
  batch.dispose();
});
it("speaks a settled heading before the next reference and holds partial strings", () => {
  const voice = new Voice({ library });
  voice.push('root = Stack([h, b])\nh = Text("Dinner")\n', true);
  expect(voice.transcript).toEqual(["Dinner"]);
  voice.push('b = Text("Chick', true);
  expect(voice.transcript).toEqual(["Dinner"]);
  voice.end('en")');
  expect(voice.transcript).toEqual(["Dinner", "Chicken"]);
  voice.dispose();
});
