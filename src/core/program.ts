import { createParser, createStreamingParser, type Library,  } from "@openuidev/lang-core";
import { prepareExpressions } from "./expressions.js";
import { joinBranches, programBody, streamingSource } from "./source.js";
import { defaultLibrary } from "./library.js";

export function createProgramParser(library: Library = defaultLibrary) {
  const schema = library.toJSONSchema();
  const parser = createParser(schema, library.root);
  const parse = (source: string) => {
    const program = joinBranches(programBody(source));
    return prepareExpressions(parser.parse(program), program);
  };
  return {
    parse,
    stream() {
      const stream = createStreamingParser(schema, library.root);
      let source = "";
      return {
        push(chunk: string) {
          source += chunk;
          const program = streamingSource(joinBranches(programBody(source)));
          return prepareExpressions(stream.set(program), program);
        },
        end: () => parse(source),
      };
    },
  };
}

