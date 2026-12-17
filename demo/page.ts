import { draw, resetBoard, highlight } from "./board.js";

import recording from "./kitchen.sse";
import { Kitchen, question } from "../src/kitchen.js";
import { browserOutput, microphone } from "../src/browser.js";
const mode = document.querySelector("#voice")!;

const button = (id: string) => document.querySelector<HTMLButtonElement>("#" + id)!;
const mic = button("mic"),
  start = button("start"),
  sound = button("sound");
const caption = document.querySelector("#caption")!,
  log = document.querySelector("#log")!;
const status = document.querySelector("#status")!;
const reply = document.querySelector<HTMLInputElement>("#reply")!;
const captions = document.querySelector<HTMLInputElement>("#captions")!;
let output: ReturnType<typeof browserOutput> | undefined;
let kitchen: Kitchen | undefined;
let enabled = !!globalThis.speechSynthesis;
let stop: (() => void) | undefined;
let playback = new AbortController();
let pending = Promise.resolve();

function append(text: string, user = false) {
  const line = document.createElement("p"),
    name = document.createElement("strong");
  name.textContent = user ? "You" : "Assistant";
  if (user) line.className = "you";
  line.append(name, document.createTextNode(text));
  log.append(line);
  log.scrollTop = log.scrollHeight;
  caption.textContent = text;
}
function reset() {
  log.replaceChildren();
  append(question, true);
}
reset();
captions.onchange = () => {
  caption.toggleAttribute("hidden", !captions.checked);
};
function setSound(on: boolean) {
  enabled = on;
  sound.textContent = enabled ? "Sound on" : "Sound off";
  sound.setAttribute("aria-pressed", String(on));
}
setSound(enabled);
sound.disabled = !enabled;
sound.onclick = () => {
  setSound(!enabled);
  if (!enabled) playback.abort();
  else playback = new AbortController();
};
function begin() {
  kitchen?.dispose();
  document.body.classList.remove("playing");
  reset();
  resetBoard();
  mode.textContent = stop ? "Listening" : "Ready";
  output ??= browserOutput(highlight);
  const session = (kitchen = new Kitchen(
    recording,
    {
      async speak(text, signal, cue) {
        if (text) {
          append(text);
          draw(session, text);
        }
        if (!enabled) return;
        mode.textContent = "Speaking";
        document.body.classList.add("playing");
        try {
          await output!.speak(text, AbortSignal.any([signal, playback.signal]), cue);
        } finally {
          if (kitchen === session) {
            document.body.classList.remove("playing");
            mode.textContent = signal.aborted ? "Interrupted" : stop ? "Listening" : "Ready";
          }
        }
      },
    },
    75,
    {
      onAudioFailure() {
        setSound(false);
        status.textContent = "Speech unavailable. Follow the transcript.";
      },
    },
  ));
  start.textContent = "↻ Restart";
  status.textContent = "Choose a recipe by name or number";
  pending = session.start();
}
start.onclick = begin;
function send(text: string) {
  if (!text.trim()) return;
  if (!kitchen || /what can i cook/i.test(text)) {
    begin();
    if (/what can i cook/i.test(text)) return;
  }
  const session = kitchen!;
  session.interrupt();
  pending = pending.then(async () => {
    if (kitchen !== session) return;

    append(text, true);
    status.textContent = stop ? "Listening · Headphones recommended" : "Reply by voice or text";
    await session.respond(text);
  });
}
document.querySelector("form")!.onsubmit = (e) => {
  e.preventDefault();
  send(reply.value);
  reply.value = "";
  reply.focus();
};
function stopped(message: string) {
  stop = undefined;
  releaseMeter();
  mode.textContent = "Ready";
  mic.lastChild!.textContent = " Mic off";
  mic.setAttribute("aria-pressed", "false");
  status.textContent = message ? "Microphone unavailable. Type a reply instead." : "Microphone off";
}
const input = microphone(stopped);
mic.onclick = () => {
  if (stop) {
    stop();
    stopped("");
    return;
  }
  if (!input) return stopped("unsupported");
  if (!kitchen) begin();
  try {
    stop = input.start(send, () => kitchen?.interrupt());
    mode.textContent = "Listening";
    void monitor(stop);
    mic.lastChild!.textContent = " Mic on";
    mic.setAttribute("aria-pressed", "true");
    status.textContent = "Listening · Headphones recommended";
  } catch {
    stopped("error");
  }
};

resetBoard();
document.getElementById("board")!.onclick = (e) => {
  const target = (e.target as Element).closest("button");
  if (!target) return;
  if (target.dataset.count) {
    const count = Number(target.dataset.count);
    const field = target.closest(".field")!;
    field.querySelector("span")!.textContent = String(count);
    field
      .querySelectorAll("button")
      .forEach((b, i) => (b.dataset.count = String(Math.max(1, Math.min(8, count + (i ? 1 : -1))))));
    const submit = document.querySelector<HTMLButtonElement>("#board .action")!;
    submit.disabled = false;
    submit.dataset.reply = String(count);
    field.classList.remove("bad");
    document.getElementById("hint")!.textContent = "Choose 1–8 servings";
  } else if (target.dataset.reply) send(target.dataset.reply);
};
let releaseMeter = () => {};
async function monitor(owner: () => void) {
  const level = document.querySelector<HTMLMeterElement>("#level")!;
  let stream: MediaStream | undefined;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (owner !== stop) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const data = new Float32Array(analyser.fftSize);
    level.hidden = false;
    const interval = setInterval(() => {
      analyser.getFloatTimeDomainData(data);
      level.value = Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length) * 6;
    }, 80);
    releaseMeter = () => {
      clearInterval(interval);
      stream?.getTracks().forEach((t) => t.stop());
      void context.close();
      level.hidden = true;
    };
  } catch {
    stream?.getTracks().forEach((t) => t.stop());
  }
}
