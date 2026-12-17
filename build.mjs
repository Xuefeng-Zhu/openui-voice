import { build } from "esbuild";
import { chmod, copyFile, mkdir } from "node:fs/promises";
await mkdir("dist/demo", { recursive: true });
await chmod("dist/cli.js", 0o755);
await copyFile("demo/kitchen.sse", "dist/kitchen.sse");
await copyFile("demo/index.html", "dist/demo/index.html");
for (const file of ["instrument-sans-latin-wght-normal.woff2", "OFL.txt"])
  await copyFile("demo/" + file, "dist/demo/" + file);
await copyFile("src/core/default-library/LICENSE", "dist/core/default-library/LICENSE");
await copyFile("tests/fixtures/LICENSE", "dist/fixtures-LICENSE");
await build({
  entryPoints: ["demo/page.ts"],
  bundle: true,
  format: "iife",
  target: "es2022",
  minify: true,
  loader: { ".sse": "text" },
  outfile: "dist/demo/page.js",
});
