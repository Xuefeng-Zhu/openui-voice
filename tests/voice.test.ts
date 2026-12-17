import { expect, it, vi } from "vitest";
import { browserOutput, microphone, Voice, TypedInput, SpeechQueue } from "../src/index.js";
import { nodeOutput } from "../src/node.js";
import { live } from "../src/live.js";

it("summarizes tables, pages, locates rows and sorts currency numerically", async () => {
  const v = new Voice().end(
    'root = Table([Col("Price", ["$20","$3","$120","$9"]),Col("Status",["due","due","overdue","due"])])',
  );
  expect(v.transcript[0]).toMatch(/4 rows, 1 overdue.*Row 2/);
  expect(v.transcript[0]).not.toContain("Row 3");
  await v.respond("next");
  expect(v.transcript.at(-1)).toMatch(/Row 3.*120/);
  await v.respond("read row four");
  expect(v.transcript.at(-1)).toContain("$9");
  await v.respond("sort by price");
  expect(v.transcript.at(-1)).toMatch(/\$3.*\$9/);
  await v.respond("more");
  expect(v.transcript.at(-1)).toMatch(/\$20.*\$120/);
  v.dispose();
});
it("queues structural sounds and only enumerates chart points on request", async () => {
  const cues: string[] = [];
  const v = new Voice({
    output: {
      speak(_, __, cue) {
        if (cue) cues.push(cue);
      },
    },
  }).end(
    'root = Stack([Card([CardHeader("Prep"), Steps([StepsItem("Chop","Onion"),StepsItem("Mix","Oil"),StepsItem("Cook","Rice")])]), LineChart(["May","June","July"],[Series("Cost",[1,2,9])])])',
  );
  await v.queue.drain();
  expect(cues).toEqual(["card", "list", "list"]);
  expect(v.transcript.join(" ")).toMatch(
    /Prep.*List of 3.*Chop.*Mix.*up overall.*minimum 1.*maximum 9.*largest change 7/,
  );
  expect(v.transcript.join(" ")).not.toMatch(/Cook|Value 2/);
  await v.respond("more");
  expect(v.transcript.at(-1)).toContain("Cook");
  await v.respond("chart two");
  await v.respond("read points");
  expect(v.transcript.at(-1)).toMatch(/May.*June.*July/);
  v.dispose();
});
it("interrupts in-flight output, discards queued speech and accepts fresh speech", async () => {
  const heard: string[] = [];
  const queue = new SpeechQueue({
    speak(text, signal) {
      heard.push(text);
      if (text === "old")
        return new Promise<void>((resolve) =>
          signal.addEventListener("abort", () => {
            heard.push("aborted");
            resolve();
          }),
        );
    },
  });
  queue.say("old");
  queue.say("discard");
  await Promise.resolve();
  queue.interrupt();
  queue.say("new");
  await queue.drain();
  expect(heard).toEqual(["old", "aborted", "new"]);
});
it("uses typed input with synonyms and detaches on disposal", async () => {
  const input = new TypedInput(),
    onAction = vi.fn();
  const v = new Voice({ input, onAction }).end('root = Button("Reserve", @ToAssistant("saved"))');
  input.send("book please");
  await new Promise((r) => setTimeout(r, 0));
  v.dispose();
  input.send("book");
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onAction.mock.calls[0][0].humanFriendlyMessage).toBe("saved");
});
it("confirms and scopes duplicate field names to the chosen form", async () => {
  const onAction = vi.fn();
  const v = new Voice({ onAction }).end(
    'root = Stack([Form("a", Buttons([Button("Save A", @ToAssistant("a"))]), [FormControl("Name", Input("name"))]),Form("b", Buttons([Button("Save B", @ToAssistant("b"))]), [FormControl("Name", Input("name"))])])',
  );
  for (const text of ["Lee", "Alex", "save a"]) await v.respond(text);
  expect(onAction).not.toHaveBeenCalled();
  expect(v.transcript.at(-2)).not.toContain("Alex");
  await v.respond("confirm");
  expect(onAction.mock.calls[0][0].formState).toEqual({
    a: { name: { value: "Lee", componentType: "input" } },
  });
  v.dispose();
});
it("announces unsupported components and holds unsealed replacements", () => {
  const v = new Voice();
  v.push('root = Stack([TextContent("old")])\n');
  expect(v.transcript).toEqual([]);
  v.end('root = Stack([Mystery("new")])');
  expect(v.transcript).toEqual(["Unsupported component. Mystery."]);
  v.dispose();
});
it("runs Node transcript-only without fetching speech", async () => {
  const write = vi.fn();
  await nodeOutput(write, "").speak("hello", new AbortController().signal);
  expect(write).toHaveBeenCalledWith("hello");
});
it("handles fragmented Chat Completions SSE and supplies a library prompt", async () => {
  const v = new Voice();
  const data =
    "data: " +
    JSON.stringify({ choices: [{ delta: { content: 'root = TextContent("hi")' } }] }) +
    "\r\n\r\ndata: [DONE]";
  const fetcher = vi.fn(
    async (_url: string, _options: RequestInit) =>
      new Response(
        new ReadableStream({
          start(c) {
            for (const part of [data.slice(0, 12), data.slice(12)]) c.enqueue(new TextEncoder().encode(part));
            c.close();
          },
        }),
      ),
  );
  vi.stubGlobal("fetch", fetcher);
  try {
    await live(v, "hello", "https://example.invalid", "test");
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body)).messages[0].content).toContain("TextContent");
    expect(v.transcript).toEqual(["hi"]);
  } finally {
    vi.unstubAllGlobals();
    v.dispose();
  }
});
it.each(["Query", "Mutation"])("retries a rejected %s without repeating static text", async (kind) => {
  const mutation = kind === "Mutation";
  const tool = vi.fn().mockRejectedValueOnce(Error("test outage")).mockResolvedValue({ message: "done" });
  // Core 1.3 logs rejected queries even with an onError callback.
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const v = new Voice({ tools: { example: tool } });
  try {
    v.end(
      mutation
        ? 'root = Stack([TextContent("Title"),Button("send", @Run(run)), TextContent(run.data.message)])\nrun = Mutation("example", {})'
        : 'root = Stack([TextContent("Title"),TextContent(run.message)])\nrun = Query("example", {}, {message:""})',
    );
    if (mutation) await v.respond("send");
    await new Promise((r) => setTimeout(r, 0));
    expect(v.transcript.slice(-2)).toEqual(["Loading.", "That failed. Say retry."]);
    await v.respond("retry");
    await new Promise((r) => setTimeout(r, 0));
    expect(tool).toHaveBeenCalledTimes(2);
    expect(v.transcript.filter((s) => s === "Title")).toHaveLength(1);
    expect(v.transcript).toContain("done");
    expect(log.mock.calls.map((call) => call[0])).toEqual(mutation ? [] : ['Query "example" failed:']);
  } finally {
    log.mockRestore();
    v.dispose();
  }
});

it("falls back to the transcript once if the optional TTS request fails", async () => {
  const fetcher = vi.fn(async (_url: string, _options: RequestInit) => new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  try {
    const write = vi.fn();
    const output = nodeOutput(write, "test");
    for (const t of ["one", "two"]) await output.speak(t, new AbortController().signal);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body)).voice_id).toBe("en_paul_confident");
    expect(write.mock.calls.flat()).toEqual(["one", "Audio unavailable. Continuing with text.", "two"]);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("routes recognition start to speech cancellation before receiving a final choice", async () => {
  const cancel = vi.fn(),
    speak = vi.fn(),
    abort = vi.fn(),
    onAction = vi.fn();
  let recognition!: Recognizer;
  class Recognizer {
    onspeechstart!: () => void;
    onresult!: (e: unknown) => void;
    start() {
      recognition = this;
    }
    abort = abort;
  }
  vi.stubGlobal("SpeechRecognition", Recognizer);
  vi.stubGlobal("speechSynthesis", { cancel, speak });
  vi.stubGlobal("SpeechSynthesisUtterance", class {});
  const v = new Voice({ input: microphone(), output: browserOutput(), onAction });
  try {
    v.end('root = Button("Reserve", @ToAssistant("saved"))');
    await Promise.resolve();
    expect(speak).toHaveBeenCalledOnce();
    recognition.onspeechstart();
    expect(cancel).toHaveBeenCalledOnce();
    recognition.onresult({ resultIndex: 0, results: [[{ transcript: "reserve" }]] });
    await new Promise((r) => setTimeout(r, 0));
    expect(onAction).toHaveBeenCalledOnce();
  } finally {
    v.dispose();
    vi.unstubAllGlobals();
  }
  expect(abort).toHaveBeenCalledOnce();
});
