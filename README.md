# openui-voice

OpenUI Lang becomes a conversation you can interrupt, navigate and answer with your hands full.

**OpenUI Lang 1.0** · **59/59** program fixtures · **12/12** spoken interaction fixtures · **58/58** source programs checked at every prefix. [Test matrix and scope](CONFORMANCE.md)

## 30-second quickstart

From this checkout with Node 22.12 or newer and npm, run

```sh
npm ci
npm run build
npx --offline openui-voice demo
```

The session opens with “What can I cook tonight with chicken and rice?” Try these replies, one per turn. Zero exercises validation. The first pantry lookup fails on purpose.

```text
the second one
0
two
skip
review
start cooking
confirm
check pantry
retry
add to shopping list
```

The final answer is “Shopping list updated. Added ginger.” Type `exit` to leave. For a timer, give minutes instead of `skip` and keep the session open. The pantry and shopping list are local simulations.

**Browser** · Open `dist/demo/index.html` and press **Start demo**. The page includes the recorded [SSE stream](demo/kitchen.sse), speech controls, captions, a live transcript and a recipe board. Choose a dish, adjust servings, review the timer, then follow the scaled checklist and pantry updates. Expand OpenUI Lang to see the active source line. No server or model is needed for typed replay. For microphone access, serve the built directory on localhost if your browser restricts local files.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist/demo
```

Open [localhost](http://127.0.0.1:8000/), use headphones to prevent echo and turn on the mic. Browser speech services vary and may send audio or text to a remote service. For fully offline replay use typed input with sound off.

## Install locally

This package is unpublished. Run `npm pack` in the checkout, then in a consuming project run

```sh
npm install /path/to/openui-voice-0.1.0.tgz
npx openui-voice demo
```

The tarball includes ESM, TypeScript declarations, the CLI and the static demo under `node_modules/openui-voice/dist/demo/`.

## Render a conversation

```js
import { Voice } from "openui-voice";
import { nodeOutput } from "openui-voice/node";

const voice = new Voice({
  output: nodeOutput(),
  onAction: event => console.log(event.humanFriendlyMessage)
});
voice.push('root = Stack([title, choice])\n', true);
voice.push('title = TextContent("Dinner for two.")\n', true);
await voice.queue.drain(); // The title can already be heard.
voice.end('choice = Button("Reserve", @ToAssistant("Table requested"))');
await voice.queue.drain();
await voice.respond("book");
voice.dispose();
```

For a browser bundler, import `browserOutput` and `microphone` from the main entry point. From a user gesture, create `new Voice({ output: browserOutput(), input: microphone() })`. Pass typed replies to `voice.respond(text)` or connect a `TypedInput` and call its `send(text)`. Without an output adapter, read `voice.transcript` for planned utterances. A custom `SpeechOutput.speak(text, signal, cue)` should settle when playback ends and stop on abort. A `SpeechInput.start(receive, interrupt)` calls interrupt when speech starts and returns a cleanup function.

Node prints a transcript. When `MISTRAL_API_KEY` is set, the Node adapter sends utterances to Voxtral for `en_paul_confident` speech and plays WAV audio with `ffplay`. Unset the key for local-only text. A failed request or playback switches to text.

## Voice mapping

| OpenUI input | Conversation |
| --- | --- |
| Text, headings, cards | Reading order, with a short card cue and a distinct list cue in browser audio. Terminals use the bell. |
| Lists and tables | Count, overdue count when present, then two rows. Say “next”, “more”, “read row four” or “sort by price descending”. |
| Charts | Series extrema and, for ordered charts, overall direction and largest change. Say “read points” for values. Collections share one numbering sequence in reading order, e.g. “chart two”. |
| Forms | One field per turn. Invalid answers get a reason. Say “skip”, “go back” or “review”, choose a submit button, then confirm. Each submission uses its own form scope. |
| Buttons | Labels, common synonyms such as “book” for “reserve”, or “the second one”. Host callbacks receive the resulting actions. |
| Query and Mutation | Register async functions by name in `tools`. Loading and failure prompts precede a possible “retry”. Changed lines are spoken on completion. The kitchen query returns a retry choice on its first attempt. |
| Unknown components | Spoken fallback with the component name when available. |

### Streaming contract

`Voice` uses the official `@openuidev/lang-core` parser and renderer runtime. The voice layer plans utterances, tracks changes, routes intents and queues playback. Call `push(delta, true)` **only when the producer seals all statements so far**. This promises complete statements, no later replacements, continuation lines or source reinterpretation. A closed, static prefix of the root stack can then speak before later references arrive. Unresolved dependencies and dynamic content wait. Bare `push(delta)` buffers untrusted chunks until `end()` because a later assignment can replace earlier text. Send interaction replies after `end()`. Barge-in cancels current and queued output.

### Optional live CLI

Set `OPENUI_ENDPOINT` to a full OpenAI-compatible Chat Completions URL, `OPENUI_MODEL` to the model name and optionally `OPENUI_API_KEY` in the host environment. Run `npx openui-voice live "Show a weekly meal plan"`. This sends the library system prompt and question to that endpoint and reads one SSE response. Set `OPENUI_APPEND_ONLY=1` only for a producer that guarantees the streaming contract at every newline. The live CLI prints action events and supplies no external tools or follow-up model calls.

## Scope and verification

- English intent matching uses rules. Number words cover zero through twenty. Use digits for larger numbers. Advanced widgets such as editable tables and multi-select controls have limited support.
- Retries can replay action steps. Use idempotent tools. Treat generated programs and tool arguments as untrusted. Avoid entering secrets into a spoken or transcribed form.
- The offline tests use simulated speech events and network responses. They do not measure speech accuracy or verify a live provider.
- Run `npm run typecheck` and `npm test` for local checks. `bash scripts/ci.sh` performs a clean install, checks types, builds, runs tests serially by file and exercises the CLI with a stderr guard.

[OpenUI Lang syntax](https://www.openui.com/docs/openui-lang/syntax) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
