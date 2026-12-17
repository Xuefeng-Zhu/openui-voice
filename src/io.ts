export type Cue = "card" | "list";
export interface SpeechOutput {
  speak(text: string, signal: AbortSignal, cue?: Cue): Promise<void> | void;
}
export interface SpeechInput {
  start(receive: (text: string) => void, interrupt: () => void): () => void;
}
export class TypedInput implements SpeechInput {
  private receive?: (text: string) => void;
  start(receive: (text: string) => void) {
    this.receive = receive;
    return () => {
      this.receive = undefined;
    };
  }
  send(text: string) {
    this.receive?.(text);
  }
}
export class SpeechQueue {
  private controller = new AbortController();
  private tail = Promise.resolve();
  constructor(
    private output: SpeechOutput,
    private onFailure = () => {},
  ) {}
  say(text: string, cue?: Cue) {
    const { signal } = this.controller;
    this.tail = this.tail
      .then(async () => {
        if (!signal.aborted) await this.output.speak(text, signal, cue);
      })
      .catch(() => {
        if (!signal.aborted) this.onFailure();
      });
  }
  interrupt() {
    this.controller.abort();
    this.controller = new AbortController();
    this.tail = Promise.resolve();
  }
  async drain() {
    let pending;
    do {
      pending = this.tail;
      await pending;
    } while (pending !== this.tail);
  }
}
