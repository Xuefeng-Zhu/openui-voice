import { isElementNode, type ActionPlan, type ElementNode } from "@openuidev/lang-core";
import { collection, describe, type Collection } from "./navigation.js";
import type { Cue } from "./io.js";

export interface Button {
  label: string;
  form?: string;
  action?: ActionPlan;
  id?: string;
}
export interface Field {
  name: string;
  form?: string;
  label: string;
  node: ElementNode;
  options: { label: string; value: string }[];
}
export interface Line {
  key: string;
  text: string;
  cue?: Cue;
}
export function plan(root: ElementNode | null) {
  const lines: Line[] = [],
    buttons: Button[] = [],
    fields: Field[] = [],
    lists: Collection[] = [];
  function visit(value: unknown, path: string, form?: string, label?: string) {
    if (Array.isArray(value)) return value.forEach((v, i) => visit(v, path + "." + i, form));
    if (!isElementNode(value)) return;
    const { typeName: t, props: p, statementId: id } = value;
    const say = (text: string, cue?: Cue) => {
      if (text || cue) lines.push({ key: path, text, cue });
    };
    const read = (...keys: string[]) =>
      keys
        .map((k) => describe(p[k]))
        .filter(Boolean)
        .join(". ");
    const list = collection(t, p);
    if (list) {
      lists.push(list);
      say(list.summary(), "list");
      return;
    }
    switch (t) {
      case "Card":
        say(read("title"), "card");
        visit(p.children, path + ".children", form);
        return;
      case "Form":
        visit(p.fields ?? p.children, path + ".fields", String(p.name));
        visit(p.buttons, path + ".buttons", String(p.name));
        return;
      case "FormControl":
        visit(p.input, path + ".input", form, describe(p.label));
        return;
      case "Input":
      case "TextArea":
      case "Select":
      case "RadioGroup":
      case "DatePicker":
      case "Chips":
      case "OptionCards":
        fields.push({
          name: String(p.name),
          form,
          label: label || String(p.placeholder || p.name),
          node: value,
          options: (Array.isArray(p.items) ? p.items : []).flatMap((item) =>
            isElementNode(item) && !item.props.disabled
              ? [{ label: String(item.props.label ?? item.props.title), value: String(item.props.value) }]
              : [],
          ),
        });
        return;
      case "FollowUpItem":
      case "IconButton":
      case "Button":
        if (!p.disabled)
          buttons.push({
            label: String(p.label ?? p.text ?? p.name),
            action: p.action as ActionPlan | undefined,
            form,
            id,
          });
        return;
      case "Separator":
      case "Icon":
        return;
      case "TextContent":
      case "Text":
      case "BoldText":
        say(read("text", "value", "subtext"));
        return;
      case "Metric":
        say(read("label", "value"));
        return;
      case "Image":
      case "ImageBlock":
        say(read("alt") || "Image without a description.");
        return;
      case "Stack":
      case "Carousel":
      case "Buttons":
      case "Tabs":
      case "Accordion":
        break;
      default: {
        const text = read(
          "heading",
          "title",
          "trigger",
          "subtitle",
          "description",
          "text",
          "textMarkdown",
          "codeString",
          "details",
          "value",
          "subtext",
          "tags",
        );
        if (text) say(text);
        else if (!Object.values(p).some((x) => isElementNode(x) || Array.isArray(x)))
          say("Unsupported component. " + t + ".");
      }
    }
    for (const [k, v] of Object.entries(p))
      if (isElementNode(v) || Array.isArray(v)) visit(v, path + "." + k, form);
  }
  visit(root, "root");
  return { lines, buttons, fields, lists };
}
