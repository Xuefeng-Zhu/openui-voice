import {
  autoClose,
  parseExpression,
  split,
  tokenize,
  walkAST,
  type ASTNode,
  type Library,
} from "@openuidev/lang-core";
import { createProgramParser } from "./core/program.js";
import { joinBranches, programBody } from "./core/source.js";
import { plan } from "./plan.js";

// A producer checkpoint promises no more writes to the statements so far.
// Core omits missing children, so count only a contiguous, closed prefix
// of the original Stack. Never infer order from the filtered tree alone.
export function stableLines(source: string, library: Library) {
  const body = joinBranches(programBody(source));
  if (autoClose(body).wasIncomplete) return [];
  const nodes = new Map(split(tokenize(body)).map((s) => [s.id, parseExpression(s.tokens)]));
  const entry = nodes.get("root");
  if (entry?.k !== "Comp") return [];
  const result = createProgramParser(library).parse(body);
  const root = result.root;
  if (!root || result.meta.incomplete || result.meta.errors.length) return [];
  const seen = new Set<string>();
  function ready(ast: ASTNode): boolean {
    let ok = true;
    walkAST(ast, (n) => {
      if (n.k === "StateRef" || n.k === "Ph" || (n.k === "Comp" && ["Query", "Mutation"].includes(n.name)))
        ok = false;
      if (n.k === "Ref" && !seen.has(n.n)) {
        seen.add(n.n);
        const ref = nodes.get(n.n);
        if (!ref || !ready(ref)) ok = false;
      }
    });
    return ok;
  }
  if (entry.name !== "Stack" || entry.args[0]?.k !== "Arr")
    return ready(entry) && root.hasDynamicProps === false ? plan(root).lines : [];
  const children = root.props.children;
  if (!Array.isArray(children)) return [];
  let count = 0;
  for (const item of entry.args[0].els) {
    if (!ready(item) || children[count]?.hasDynamicProps !== false) break;
    const target = item.k === "Ref" ? nodes.get(item.n) : item;
    if (target?.k !== "Comp" || target.name !== children[count].typeName) break;
    count++;
  }
  return plan({ ...root, props: { children: children.slice(0, count) } }).lines;
}
