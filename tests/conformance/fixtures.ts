import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { libraryFromSpec, type ProgramLibrarySpec } from "../../src/core/library.js";

export const fixtures = join(dirname(fileURLToPath(import.meta.url)), "../fixtures/1.0");

function directories(path: string) {
  return readdirSync(path, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export const cases = directories(fixtures).flatMap((area) =>
  directories(join(fixtures, area)).map((name) => `${area}/${name}`),
);

export const hasFixture = (id: string, file: string) => existsSync(join(fixtures, id, file));
export const readFixture = (id: string, file: string) => readFileSync(join(fixtures, id, file), "utf8");
export const fixtureJSON = <T>(id: string, file: string): T => JSON.parse(readFixture(id, file));

export const spec = fixtureJSON<ProgramLibrarySpec>("", "library.json");
export const library = libraryFromSpec(spec, { Upper: ({ text }) => String(text ?? "").toUpperCase() });

// This fixture deliberately evaluates an inline Query as a value. Core logs
// the expected diagnostic in addition to returning the fixture's null.
import { beforeEach, vi } from "vitest";
beforeEach(({ task }) => {
  if (!task.name.includes("evaluation/001-kind-classify")) return;
  const original = console.warn;
  const warning = vi.spyOn(console, "warn").mockImplementation((...args) => {
    if (args.length !== 1 || args[0] !== "[openui] Unexpected unmapped Comp node: Query") original(...args);
  });
  return () => {
    warning.mockRestore();
  };
});
