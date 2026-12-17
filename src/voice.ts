import {
  parseStructuredRules,
  validate,
  resolveStateField,
  type ActionEvent,
  type Library,
  type OpenUIError,
} from "@openuidev/lang-core";
import { createRendererRuntime, type RendererView } from "@openuidev/lang-core/runtime";
import { defaultLibrary } from "./core/library.js";
import { displayTree, prepareExpressions } from "./core/expressions.js";
import { programBody, joinBranches, settledSource } from "./core/source.js";
import { plan, type Button, type Field, type Line } from "./plan.js";
import { choice, normalize, numberWord } from "./navigation.js";
import { SpeechQueue, type SpeechInput, type SpeechOutput } from "./io.js";
import { stableLines } from "./stable.js";

export interface VoiceOptions {
  library?: Library;
  output?: SpeechOutput;
  input?: SpeechInput;
  tools?: Record<string, (args: Record<string, unknown>) => Promise<unknown>>;
  onAction?: (event: ActionEvent) => void;
  onError?: (errors: OpenUIError[]) => void;
  onAudioFailure?: () => void;
}
export class Voice {
  readonly transcript: string[] = [];
  readonly queue: SpeechQueue;
  private library: Library;
  private runtime;
  private view!: RendererView;
  private stop?: () => void;
  private source = "";
  private complete = false;
  private disposed = false;
  private screen = plan(null);
  private previous = new Map<string, string>();
  validation?: { message: string; value: unknown };
  private field = 0;
  private activeList = 0;
  private pending?: Button;
  private retryButton?: Button;
  private status = "";
  private announcedChoices?: string;
  private errors: OpenUIError[] = [];
  private queued = false;
  private busy = false;
  constructor(options: VoiceOptions = {}) {
    this.library = options.library ?? defaultLibrary;
    this.queue = new SpeechQueue(options.output ?? { speak() {} }, options.onAudioFailure);
    this.runtime = createRendererRuntime({
      library: this.library,
      toolProvider: () => options.tools,
      callbacks: () => ({
        onAction: options.onAction,
        onError: (errors) => {
          this.errors = errors;
          options.onError?.(errors);
        },
      }),
    });
    this.runtime.subscribe(() => {
      if (this.queued) return;
      this.queued = true;
      queueMicrotask(() => {
        this.queued = false;
        if (this.complete && !this.disposed) this.refresh();
      });
    });
    this.runtime.mount();
    this.stop = options.input?.start(
      (s) => void this.respond(s),
      () => this.queue.interrupt(),
    );
  }
  get state() {
    return this.view.store.getSnapshot();
  }
  fieldValue(name: string) {
    const field = this.screen.fields.find((f) => f.name === name);
    return field && field.node.props.type !== "password" ? this.value(field).value : undefined;
  }
  get choices() {
    return this.screen.buttons.map((b) => b.label);
  }
  get promptField(): string | undefined {
    return this.screen.fields[this.field]?.name;
  }
  get awaitingConfirmation() {
    return !!this.pending;
  }
  announce(text: string, cue?: Line["cue"]) {
    if (this.disposed) return;
    if (text) this.transcript.push(text);
    this.queue.say(text, cue);
  }
  private diff(lines: Line[]) {
    const next = new Map<string, string>();
    for (const { key, text, cue } of lines) {
      next.set(key, text);
      if (this.previous.get(key) !== text) this.announce(text, cue);
    }
    this.previous = next;
  }
  push(chunk: string, checkpoint = false) {
    if (this.complete) throw new Error("Stream already ended");
    this.source += chunk;
    if (checkpoint) {
      const lines = stableLines(this.source, this.library);
      if (lines.length > this.previous.size) this.diff(lines);
    }
  }
  end(tail = "") {
    this.push(tail);
    this.source = settledSource(joinBranches(programBody(this.source))).source;
    this.complete = true;
    this.refresh(true);
    return this;
  }
  private refresh(initial = false) {
    const { tree, view } = this.runtime.render(this.source, false);
    this.view = view;
    const result = this.runtime.getParseResult();
    if (result) prepareExpressions(result, this.source);
    this.runtime.commit();
    const next = plan(displayTree(tree, view, result, this.library).root);
    next.lists.forEach((list, i) => {
      const old = this.screen.lists[i];
      if (old && JSON.stringify(old.rows) === JSON.stringify(list.rows)) next.lists[i] = old;
    });
    this.screen = next;
    const mutations =
      result?.mutationStatements.map((m) => view.queryManager.getMutationResult(m.statementId)) ?? [];
    const failed = tree.queryErrors.length || mutations.some((m) => m?.status === "error");
    const loading = view.queryManager.isAnyLoading() || mutations.some((m) => m?.status === "loading");
    const status = loading ? "Loading." : failed ? "That failed. Say retry." : "";
    if (status !== this.status && status) this.announce(status);
    this.status = status;
    if (!loading && !failed) this.diff(next.lines);
    if (initial) {
      for (const e of this.errors)
        if (e.code === "unknown-component")
          this.announce("Unsupported component. " + (e.component ?? e.statementId ?? "Unknown") + ".");
      if (
        !loading &&
        !failed &&
        !next.lines.length &&
        !next.fields.length &&
        !next.buttons.length &&
        !this.errors.some((e) => e.code === "unknown-component")
      )
        this.announce("No readable content.");
    }
    if (!loading && !failed && this.announcedChoices !== JSON.stringify(this.choices)) {
      this.announcedChoices = JSON.stringify(this.choices);
      this.prompt();
    }
  }
  private value(f: Field) {
    const v = this.view;
    return resolveStateField(
      f.name,
      f.node.props.value,
      v.store,
      v.evaluationContext,
      (name) => v.getFieldValue(f.form, name),
      (name, x) => v.setFieldValue(f.form, f.node.typeName.toLowerCase(), name, x),
    );
  }
  private prompt() {
    const f = this.screen.fields[this.field];
    if (f)
      this.announce(
        f.label + "?" + (f.options.length ? " Say " + f.options.map((o) => o.label).join(" or ") + "." : ""),
      );
    else if (this.choices.length)
      this.announce("Say " + this.choices.map((s) => "‘" + s + "’").join(" or ") + ".");
  }
  private review(form?: string) {
    const items = this.screen.fields
      .filter((f) => form === undefined || f.form === form)
      .map(
        (f) =>
          f.label + ", " + (f.node.props.type === "password" ? "hidden" : this.value(f).value || "skipped"),
      );
    if (items.length) this.announce(items.join(". ") + ".");
  }
  private error(f: Field, x: unknown) {
    const p = f.node.props;
    const rules = {
      ...(p.type === "number" ? { numeric: true } : p.type === "email" ? { email: true } : {}),
      ...Object(p.rules),
    };
    return validate(x, parseStructuredRules(rules));
  }
  private async trigger(button: Button) {
    this.pending = undefined;
    this.busy = true;
    try {
      await this.view.triggerAction(button.label, button.form, button.action);
      this.refresh();
      this.retryButton = this.status.includes("failed") ? button : undefined;
    } finally {
      this.busy = false;
    }
  }
  async respond(raw: string) {
    this.queue.interrupt();
    if (this.disposed || !this.complete || this.busy) return;
    this.validation = undefined;
    const s = normalize(raw);
    const { fields, buttons, lists } = this.screen;
    if (s === "retry" && this.status.includes("failed")) {
      if (this.retryButton) return this.trigger(this.retryButton);
      this.runtime.retry();
      this.refresh();
      return;
    }
    if (s === "go back" || s === "back") {
      this.pending = undefined;
      this.field = Math.max(0, this.field - 1);
      return this.prompt();
    }
    if (s === "review") {
      this.review(this.pending?.form);
      return this.pending ? this.announce("Say confirm or go back.") : this.prompt();
    }
    if (this.pending) {
      if (["confirm", "yes"].includes(s)) return this.trigger(this.pending);
      if (["no", "cancel"].includes(s)) {
        this.pending = undefined;
        return this.prompt();
      }
      return this.announce("Say confirm, cancel or go back.");
    }
    const select = /^(?:table|list|chart) (\w+)$/.exec(s);
    if (select && lists[Number(numberWord(select[1])) - 1]) {
      this.activeList = Number(numberWord(select[1])) - 1;
      const list = lists[this.activeList];
      list.cursor = 0;
      return this.announce(list.summary());
    }
    const reply = lists[this.activeList]?.command(s);
    if (reply) return this.announce(reply);
    const f = fields[this.field];
    if (f) {
      const skipped = s === "skip";
      const option =
        f.options[
          choice(
            s,
            f.options.map((o) => o.label),
          )
        ];
      const x = skipped
        ? ""
        : (option?.value ?? (f.node.props.type === "number" ? numberWord(raw) : raw.trim()));
      const error =
        !skipped && f.options.length && !option ? "Choose one of the listed options." : this.error(f, x);
      if (error) {
        this.validation = { message: error, value: f.node.props.type === "password" ? undefined : x };
        this.announce(error);
        return this.prompt();
      }
      this.value(f).setValue(x);
      this.field++;
      this.refresh();
      return this.prompt();
    }
    const button = buttons[choice(s, this.choices)];
    if (!button) {
      this.announce("I didn't catch that.");
      return this.prompt();
    }
    const scoped = fields.filter((f) => f.form === button.form);
    if (scoped.length && !["cancel", "reset"].includes(normalize(button.label))) {
      for (const field of scoped) {
        const error = this.error(field, this.value(field).value);
        if (error) {
          this.field = fields.indexOf(field);
          this.announce(error);
          return this.prompt();
        }
      }
      this.pending = button;
      this.review(button.form);
      return this.announce("Say confirm to " + button.label + ", or go back.");
    }
    return this.trigger(button);
  }
  dispose() {
    this.disposed = true;
    this.stop?.();
    this.queue.interrupt();
    this.runtime.unmount();
  }
}
