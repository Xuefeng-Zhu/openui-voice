import { isElementNode } from "@openuidev/lang-core";

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const ordinals = [
  "first",
  "second",
  "third",
  "fourth",
  "fifth",
  "sixth",
  "seventh",
  "eighth",
  "ninth",
  "tenth",
];
const digits =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(
    " ",
  );
export function numberWord(s: string) {
  const i = digits.indexOf(normalize(s));
  return i < 0 ? s : String(i);
}
export function choice(input: string, labels: string[]) {
  const s = normalize(input)
    .replace(/^(?:please |i want |choose |pick the )/, "")
    .replace(/ please$/, "");
  const names = labels.map(normalize);
  if (names.includes(s)) return names.indexOf(s);
  const word = s.replace(/^(the |option |number )/, "").replace(/ one$/, "");
  const index = ordinals.indexOf(word);
  if (index >= 0) return index;
  if (/^\d+$/.test(numberWord(word))) return Number(numberWord(word)) - 1;
  const groups = [
    ["reserve", "book", "make a reservation"],
    ["cancel", "stop", "never mind"],
    ["confirm", "yes", "submit", "send"],
    ["save", "store"],
  ];
  const synonyms = groups.find((g) => g.includes(s)) ?? [s];
  const matches = names.flatMap((name, i) =>
    synonyms.some((w) => name === w || (w.length >= 3 && (" " + name + " ").includes(" " + w + " ")))
      ? [i]
      : [],
  );
  return matches.length === 1 ? matches[0] : -1;
}
type Props = Record<string, unknown>;
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const props = (v: unknown): Props =>
  isElementNode(v) ? v.props : v && typeof v === "object" ? (v as Props) : {};
export function describe(v: unknown): string {
  if (Array.isArray(v)) return v.map(describe).join(", ");
  if (v && typeof v === "object") {
    const p = props(v);
    return Object.entries(p)
      .filter(([k]) => !["action", "src", "id", "variant", "type"].includes(k))
      .map(([, x]) => describe(x))
      .join(", ");
  }
  return String(v ?? "");
}
export class Collection {
  cursor = 0;
  constructor(
    public title: string,
    public keys: string[],
    public rows: string[][],
    public chart = false,
  ) {}
  line(i: number) {
    return (
      "Row " +
      (i + 1) +
      ". " +
      this.rows[i].map((x, j) => [this.keys[j], x].filter(Boolean).join(" ")).join(", ") +
      "."
    );
  }
  page(count = 2) {
    const start = this.cursor;
    this.cursor = Math.min(this.rows.length, start + count);
    return (
      this.rows
        .slice(start, this.cursor)
        .map((_, i) => this.line(i + start))
        .join(" ") || "End of " + this.title + "."
    );
  }
  summary() {
    if (this.chart) return this.title;
    const overdue = this.rows.filter((r) => r.some((x) => /\boverdue\b/i.test(x))).length;
    return (
      this.title +
      " of " +
      this.rows.length +
      (this.title === "Table" ? " rows" : " items") +
      (overdue ? ", " + overdue + " overdue" : "") +
      ". " +
      this.page() +
      (this.rows.length > 2 ? " Say more, next, or read a row." : "")
    );
  }
  command(s: string) {
    if (s === "next" || s === "more") return this.page(s === "next" ? 1 : 2);
    if (this.chart && /^(read |show )?(all )?(points|data)$/.test(s)) {
      this.cursor = 0;
      return this.page(this.rows.length);
    }
    const row = /^(?:read )?(?:row|item|point) (\w+)$/.exec(s);
    if (row) {
      const n = Number(numberWord(row[1]));
      if (!this.rows[n - 1]) return "Choose a row from 1 to " + this.rows.length + ".";
      this.cursor = n;
      return this.line(n - 1);
    }
    if (s.startsWith("sort by ")) {
      const key = s.slice(8).replace(/ (ascending|descending)$/, "");
      const i = this.keys.findIndex((k) => normalize(k) === key);
      if (i < 0) return "Choose a column. " + this.keys.join(", ");
      const numeric = (v: string) => Number(v.replace(/[$£€,]/g, ""));
      this.rows.sort(
        (a, b) =>
          (s.endsWith(" descending") ? -1 : 1) *
          (Number.isFinite(numeric(a[i]) - numeric(b[i]))
            ? numeric(a[i]) - numeric(b[i])
            : a[i].localeCompare(b[i])),
      );
      this.cursor = 0;
      return "Sorted by " + key + ". " + this.page();
    }
  }
}
export function collection(type: string, p: Props) {
  if (type === "Table") {
    const cols = array(p.columns).map(props);
    const data = cols.map((c) => array(c.data));
    return new Collection(
      "Table",
      cols.map((c) => describe(c.label)),
      Array.from({ length: Math.max(0, ...data.map((a) => a.length)) }, (_, i) =>
        data.map((a) => describe(a[i])),
      ),
    );
  }
  if (["List", "ListBlock", "EntityList", "Steps"].includes(type))
    return new Collection(
      "List",
      [""],
      array(p.items ?? p.rows ?? p.children).map((x) => [describe(x)]),
    );
  if (!type.endsWith("Chart")) return;
  const rows: string[][] = [];
  const parts = array(p.series ?? p.datasets ?? [p])
    .map(props)
    .map((series) => {
      const points = array(series.values ?? series.points).flatMap((v, i) => {
        const y = Number(props(v).y ?? v);
        const x = describe(props(v).x ?? array(p.labels)[i] ?? i + 1);
        if (v == null || !Number.isFinite(y)) return [];
        rows.push([describe(series.category ?? series.name), x, String(y)]);
        return [{ x, y }];
      });
      if (!points.length) return "No data.";
      const min = points.reduce((a, b) => (a.y <= b.y ? a : b)),
        max = points.reduce((a, b) => (a.y >= b.y ? a : b));
      const change = points.at(-1)!.y - points[0].y;
      const trend = /Pie|Radial|Stacked|Radar/.test(type)
        ? ""
        : change > 0
          ? "up overall"
          : change < 0
            ? "down overall"
            : "unchanged overall";
      let jump = 0,
        at = "";
      points.slice(1).forEach(({ x, y }, i) => {
        const d = y - points[i].y;
        if (Math.abs(d) > Math.abs(jump)) {
          jump = d;
          at = x;
        }
      });
      return (
        [
          series.category ?? series.name,
          trend,
          "minimum " + min.y + " at " + min.x,
          "maximum " + max.y + " at " + max.x,
          trend && jump !== 0 ? "largest change " + jump + " at " + at : "",
        ]
          .filter(Boolean)
          .join(", ") + "."
      );
    });
  return new Collection(
    "Chart. " + parts.join(" ") + " Say read points for details.",
    ["Series", "At", "Value"],
    rows,
    true,
  );
}
