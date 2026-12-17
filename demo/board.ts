import recording from "./kitchen.sse";
import type { Kitchen } from "../src/kitchen.js";
import { ingredients } from "./ingredients.js";

const board = document.querySelector<HTMLElement>("#board")!;
const source = document.querySelector("code")!;
const program: Record<string, string> = {};
for (const line of recording.split("\n")) {
  if (!line.startsWith("data: {")) continue;
  const { stage, delta } = JSON.parse(line.slice(6));
  program[stage] = (program[stage] || "") + delta;
}

function bowl(lemon: boolean) {
  const garnish = lemon
    ? '<g transform="translate(136 54) rotate(33)"><path fill="#ffcb32" d="M-32 0a32 32 0 0 1 64 0Z"/><path stroke="#fff9dc" stroke-width="4" d="M-26 -3H26M0 -3v-24M0 -3l-20 -15M0 -3l20 -15"/></g>'
    : '<path d="M116 46l28 -21m-20 31 34 -19m-21 24 29 -12" stroke="#26815b" stroke-width="8"/>';
  return `<svg viewBox="0 0 210 156" aria-hidden="true" stroke="#082e2a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
  <ellipse stroke="none" fill="#082e2a" opacity=".13" cx="108" cy="141" rx="78" ry="9"/>
  <path fill="#fffdf4" d="M72 123v15q32 13 66 0v-15Z"/>
  <path fill="${lemon ? "#ff9973" : "#267964"}" d="M12 67Q26 136 105 135T198 67Z"/>
  <ellipse fill="#fffdf4" cx="105" cy="66" rx="93" ry="39"/>
  <path fill="${lemon ? "#ffde76" : "#f7e5bb"}" d="M21 74Q27 50 50 49Q65 21 97 30Q116 16 139 37Q175 36 189 74Q177 97 105 98Q38 96 21 74Z"/>
  <path fill="#df793b" d="M39 62q0 -19 25 -22l31 20q-1 19 -26 21Z M65 39q10 -17 29 -11l27 23q-2 13 -21 16Z M97 29q18 -8 30 5l13 14 -16 8Z"/>
  <path stroke="#924226" d="M52 54l10 7m-2 -13 18 13m3 -24 14 12m-5 -15 13 11"/>
  ${garnish}
  <path stroke="#188453" stroke-width="6" d="M80 85l5 -3m12 -5 6 4m13 -9 4 -3m12 11 6 -5m-94 -6 5 1m6 -41 -6 3"/>
  <path stroke="white" fill="none" d="M43 102q24 20 51 19"/>
  </svg>`;
}
const recipes = ["citrus", "ginger"].map((id, i) => {
  const line = program.recipes.split("\n").find((l) => l.startsWith(id + " ="))!;
  const [, title, description] = line.split('"').filter((_, j) => j === 0 || j % 2);
  return { id, title, description, icon: bowl(!i) };
});
const action = (label: string, reply = label) =>
  `<button class="action" data-reply="${reply}">${label}</button>`;
const steps = ["Brown", "Stir", "Simmer"];
let invalidField: string | undefined;
let listed = false;
let step = -1,
  deadline = 0,
  error = "",
  attempted = "",
  stock = "",
  adding = false;
const checked = new Set<number>();
board.onchange = (e) => {
  const input = e.target as HTMLInputElement;
  if (input.checked) checked.add(+input.value);
  else checked.delete(+input.value);
};
function tick() {
  const ring = document.getElementById("ring");
  if (!ring || !deadline) return;
  const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  ring.style.setProperty("--time", (100 * left) / Number(ring.dataset.duration) + "%");
  ring.firstElementChild!.textContent = Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
}
setInterval(tick, 1000);
export function highlight(text: string, index: number) {
  if (text.includes("Timer in minutes") && text.startsWith("How many")) {
    const current = index < text.indexOf("Timer") ? 0 : 1;
    board.querySelectorAll(".field").forEach((el, i) => el.classList.toggle("active", i === current));
  }
  if (!text.includes("Brown the chicken")) return;
  const ingredient =
    ["rice", "broth", "chicken thigh", "Brown"].filter((word) => text.indexOf(word) <= index).length - 1;
  board.querySelectorAll("label").forEach((el, i) => el.classList.toggle("reading", i === ingredient));
  const next = steps.filter((s) => text.toLowerCase().indexOf(s.toLowerCase()) <= index).length - 1;
  if (step === next) return;
  step = next;
  board.querySelectorAll(".step").forEach((el, i) => el.classList.toggle("active", step === i));
}
export function resetBoard() {
  checked.clear();
  listed = false;
  step = -1;
  deadline = 0;
  error = attempted = stock = "";
  adding = false;
  draw();
}
export function draw(k?: Kitchen, text = "") {
  const stage = k?.stage || "recipes",
    voice = k?.voice;
  const selected = k?.selected || "";
  const recipe = recipes[Number(selected === "ginger")];
  const hero = `<div class="hero">${recipe.icon}<div><strong>✓ Selected</strong><h2>${recipe.title}</h2></div></div>`;
  let id = "";
  if (stage === "recipes") {
    const hot = recipes.find((r) => text === r.title || text === r.description);
    id = hot?.id || (text.startsWith("Two") ? "intro" : "pick");
    board.innerHTML = `<h2>Chicken &amp; rice</h2><div class="choices">${recipes.map((r, i) => `<button data-reply="${i + 1}" class="dish ${hot === r ? "hot" : ""}">${r.icon}<b>${r.title}</b><small>${r.description.split(" with ")[1].replace(".", "")}</small></button>`).join("")}</div>`;
  } else if (stage === "setup") {
    const field = voice?.promptField ?? (text.startsWith("Let") ? "servings" : undefined);
    const people = field === "servings",
      timer = field === "minutes",
      confirm = voice?.awaitingConfirmation;
    id = text.startsWith("Let") ? "title" : people ? "people" : timer ? "timer" : "setup";
    if (voice?.validation && voice.validation.message === text) {
      invalidField = field;
      error = text;
      attempted = String(voice.validation.value);
    }
    if (!field || field !== invalidField) error = "";
    const n = Number(voice?.fieldValue("servings")) || 0;
    const minutes = Number(voice?.fieldValue("minutes")) || 0;
    const value = error && /^[+-]?\d+(\.\d+)?$/.test(attempted) ? attempted : "—";
    const amount = people && error ? value : n || 1;
    const time = timer && error ? value : minutes ? minutes + " min" : field ? "—" : "Skipped";
    const fieldClass = (active: boolean) => (active ? (error ? "bad" : "active") : "");
    const adjust = (delta: number) =>
      `<button aria-label="${delta < 0 ? "Decrease" : "Increase"} servings" data-count="${Math.max(1, Math.min(8, (Number(amount) || 0) + delta))}">${delta < 0 ? "−" : "+"}</button>`;
    board.innerHTML =
      hero +
      `<div class="pair">
    <div class="field ${fieldClass(people)}"><b>Servings</b><div class="line">${people ? adjust(-1) : ""}<span>${amount}</span>${people ? adjust(1) : ""}</div></div>
    <div class="field ${fieldClass(timer)}"><b>Timer</b><div class="line">${time}${timer ? action("Skip") : ""}</div></div></div>
    <div class="line">${field ? `<strong id="hint"></strong>${people ? action("Set servings", String(amount)) : ""}` : `${action("Go back")}<b>${confirm ? "Ready to cook?" : "Review"}</b>${action(confirm ? "Confirm" : "Start cooking")}`}</div>`;
    const hint = document.getElementById("hint");
    if (people && error) board.querySelector<HTMLButtonElement>(".action")!.disabled = true;
    if (text.startsWith("Let")) board.querySelector(".hero")!.classList.add("selected");
    if (hint) hint.textContent = error || (people ? "Choose 1–8 servings" : "Enter 1–90 minutes or skip");
  } else if (stage === "cook") {
    deadline = k!.deadline;
    id = text.includes("Check pantry") ? "check" : "recipe";

    board.innerHTML = `<div class="line"><div><h2>${recipe.title}</h2>Cooking for ${k!.portions} · ${deadline ? "Timer" : "Timer skipped"}</div>
    <div id="ring" data-duration="${k!.duration}"><span>Off</span></div></div>
    <div class="pair"><div>${ingredients(k!.portions)
      .map(
        (s, i) =>
          `<label><input type="checkbox" value="${i}" ${checked.has(i) ? "checked" : ""}> <span>${s}</span></label>`,
      )
      .join("")}</div>
    <div>${steps.map((s, i) => `<div class="step ${i === step ? "active" : ""}"><b>${i + 1}</b>${s}</div>`).join("")}</div></div>
    <div class="line"><span>With ${selected}</span>${action("Check pantry")}</div>`;
    tick();
  } else {
    if (text === "Loading.") {
      if (stock === "ready") adding = true;
      else stock = "loading";
    }
    if (text.includes("Pantry check failed")) stock = "bad";
    if (text.includes("Pantry checked")) stock = "ready";
    if (text.includes("Shopping list updated")) listed = k!.shopping.has(selected);
    const added = listed;
    if (added) adding = false;
    const ready = stock === "ready",
      failed = stock === "bad";
    id = text.startsWith("Say") ? "button" : added || adding ? "add" : "stock";
    board.innerHTML = `<div class="line"><h2>Pantry</h2><strong>${recipe.title}</strong></div>
    <div class="panel ${failed ? "bad" : ""}">${ready ? `<span class="chip good">Chicken ✓</span><span class="chip good">Rice ✓</span><span class="chip missing">${selected} missing</span>` : `<b>${failed ? "Pantry check failed" : "Checking pantry…"}</b>`}</div>
    <div class="line"><h2>Shopping list</h2>${added ? `<div class="added">✓ ${selected[0].toUpperCase() + selected.slice(1)}</div>` : adding ? "Adding…" : "Empty"}</div>
    <div class="line">${failed ? action("Retry") : ready && !added && !adding ? action("Add to shopping list") : added ? "List updated" : "Loading…"}</div>`;
  }
  source.textContent = (program[stage].split("\n").find((l) => l.startsWith(id + " =")) || "")
    .replaceAll("%ingredient%", selected)
    .replaceAll("%servings%", String(k?.portions));
}
