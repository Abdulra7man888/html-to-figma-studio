import fs from "node:fs";
import esbuild from "esbuild";

fs.mkdirSync("dist", { recursive: true });

await esbuild.build({
  entryPoints: ["src/content.ts"],
  bundle: true,
  outfile: "dist/content.js",
  target: "es2020",
  format: "iife",
});

await esbuild.build({
  entryPoints: ["src/popup.ts"],
  bundle: true,
  outfile: "dist/popup.js",
  target: "es2020",
  format: "iife",
});

fs.copyFileSync("manifest.json", "dist/manifest.json");
fs.copyFileSync("popup.html", "dist/popup.html");

console.log("Built apps/chrome-extension -> dist/");
