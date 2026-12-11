import fs from "node:fs";
import path from "node:path";
import esbuild from "esbuild";

fs.mkdirSync("dist", { recursive: true });

await esbuild.build({
  entryPoints: ["src/code.ts"],
  bundle: true,
  outfile: "dist/code.js",
  target: "es2020",
  format: "iife",
});

const uiResult = await esbuild.build({
  entryPoints: ["src/ui.ts"],
  bundle: true,
  write: false,
  target: "es2020",
  format: "iife",
});

const uiJs = uiResult.outputFiles[0].text;
const template = fs.readFileSync(path.resolve("src/ui.template.html"), "utf8");
const finalHtml = template.replace("<!-- INLINE_UI_SCRIPT -->", `<script>${uiJs}</script>`);
fs.writeFileSync("dist/ui.html", finalHtml, "utf8");

console.log("Built apps/figma-plugin -> dist/code.js & dist/ui.html");
