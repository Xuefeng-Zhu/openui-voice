import type { ActionEvent } from "@openuidev/lang-core";
import { describe, expect, it } from "vitest";
import { Voice } from "../../src/voice.js";
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
import { cases, fixtureJSON, hasFixture, library, readFixture } from "./fixtures.js";

type Dictionary = Record<string, unknown>;
type ToolCall = { tool: string; args: Dictionary };
type Step = { click: string } | { type: [string, string] } | { tool: string; result: unknown };
interface InteractionFixture {
  interactions: Step[];
  expected: { events: Dictionary[]; state?: Dictionary; toolCalls?: ToolCall[] };
}

const interactionCases = cases.filter((id) => hasFixture(id, "interactions.json"));

describe("OpenUI 1.0 L2 spoken interactions", () => {
  it.each(interactionCases)("%s", async (id) => {
    const { interactions, expected } = fixtureJSON<InteractionFixture>(id, "interactions.json");
    const events: ActionEvent[] = [];
    const calls: ToolCall[] = [];
    const tools: Record<string, (args: Dictionary) => Promise<unknown>> = Object.create(null);
    const setTool = ({ tool, result }: Extract<Step, { tool: string }>) => {
      tools[tool] = async (args) => {
        calls.push({ tool, args: structuredClone(args) });
        return structuredClone(result);
      };
    };
    let firstInteraction = 0;
    for (const step of interactions) {
      if (!("tool" in step)) break;
      setTool(step);
      firstInteraction++;
    }

    const renderer = new Voice({ library, tools, onAction: (event) => events.push(event) });
    try {
      renderer.end(readFixture(id, "input.oui"));
      await flush();
      for (const step of interactions.slice(firstInteraction)) {
        if ("tool" in step) setTool(step);
        else if ("type" in step) {
          expect(renderer.promptField).toBe(sourceField(readFixture(id, "input.oui"), step.type[0]));
          await renderer.respond(step.type[1]);
        } else {
          const source = readFixture(id, "input.oui");
          const label = source.match(new RegExp("^" + step.click + ' = Button\\("([^"]+)"', "m"))?.[1];
          expect(renderer.choices).toContain(label);
          await renderer.respond(label!);
          if (renderer.awaitingConfirmation) await renderer.respond("confirm");
        }
        await flush();
      }
      expect(events).toHaveLength(expected.events.length);
      expected.events.forEach((event, index) => {
        // Fixture event objects list only the keys to compare. Missing and null are equivalent.
        const actual = Object.fromEntries(Object.entries(events[index]));
        for (const [key, value] of Object.entries(event))
          expect(actual[key] ?? null, `event ${index} ${key}`).toEqual(value);
      });
      for (const [key, value] of Object.entries(expected.state ?? {}))
        expect(renderer.state[key], key).toEqual(value);
      if (expected.toolCalls) expect(calls).toEqual(expected.toolCalls);
    } finally {
      renderer.dispose();
    }
  });
});

function sourceField(source: string, id: string) {
  return source
    .split("\n")
    .find((line) => line.startsWith(id + " = "))
    ?.match(/Input\("([^"]+)"/)?.[1];
}
