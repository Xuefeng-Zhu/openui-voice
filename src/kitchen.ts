import { Voice, type VoiceOptions } from "./voice.js";
import type { SpeechOutput } from "./io.js";
export const question = "What can I cook tonight with chicken and rice?";
export class Kitchen {
  voice?: Voice;
  private next = "";
  private recipe = "";
  stage = "";
  deadline = 0;
  duration = 0;
  get selected() {
    return this.recipe;
  }
  get portions() {
    return Number(this.servings);
  }
  private servings = "";
  private timer?: ReturnType<typeof setTimeout>;
  readonly shopping = new Set<string>();
  constructor(
    private recording: string,
    private output: SpeechOutput,
    private delay = 0,
    private options: Pick<VoiceOptions, "onAudioFailure" | "onError"> = {},
  ) {}
  private async play(stage: string) {
    this.stage = stage;
    this.voice?.dispose();
    const voice = (this.voice = new Voice({
      ...this.options,
      output: this.output,
      tools: {
        checkPantry: async ({ attempt }) => {
          if (!attempt) return { failed: true, note: "Pantry check failed." };
          return {
            failed: false,
            note: "Pantry checked. You have chicken and rice. You need " + this.ingredient + ".",
          };
        },
        addItem: async ({ item }) => {
          this.shopping.add(String(item));
          return { note: "Shopping list updated. Added " + item + "." };
        },
      },
      onAction: (e) => {
        const action = e.humanFriendlyMessage;
        if (action === "lemon" || action === "ginger") {
          this.recipe = action;
          this.next = "setup";
        }
        if (action === "cook") {
          const data = (e.formState as { setup: Record<string, { value: string }> }).setup;
          this.servings = data.servings.value;
          const minutes = Number(data.minutes.value);
          if (minutes) {
            this.duration = minutes * 60;
            this.deadline = Date.now() + this.duration * 1000;
            this.timer = setTimeout(
              () => this.voice?.announce("Time is up. Check your rice."),
              minutes * 60000,
            );
            this.timer.unref?.();
          }
          this.next = "cook";
        }
        if (action === "pantry") this.next = "pantry";
      },
    }));
    for (const line of this.recording.split(/\r?\n/)) {
      if (!line.startsWith("data: {")) continue;
      const event = JSON.parse(line.slice(6)) as { stage: string; delta: string; stable: boolean };
      if (event.stage !== stage) continue;
      if (this.voice !== voice) return;
      voice.push(
        event.delta.replaceAll("%ingredient%", this.ingredient).replaceAll("%servings%", this.servings),
        event.stable,
      );
      if (this.delay) await new Promise((r) => setTimeout(r, this.delay));
    }
    if (this.voice === voice) voice.end();
  }
  private get ingredient() {
    return this.recipe === "lemon" ? "lemon" : "ginger";
  }
  start() {
    clearTimeout(this.timer);
    return this.play("recipes");
  }
  async respond(text: string) {
    if (!this.voice || /what can i cook/i.test(text)) return this.start();
    await this.voice.respond(text);
    if (this.next) {
      const stage = this.next;
      this.next = "";
      await this.play(stage);
    }
  }
  interrupt() {
    this.voice?.queue.interrupt();
  }
  dispose() {
    clearTimeout(this.timer);
    this.voice?.dispose();
    this.voice = undefined;
  }
}
