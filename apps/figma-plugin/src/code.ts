import type { IRDocument } from "@h2f/ir-schema";
import { optimizeDocument } from "@h2f/layout-optimizer";
import { buildFigmaDocument } from "@h2f/figma-builder";

figma.showUI(__html__, { width: 440, height: 580, title: "HTML-to-Figma Studio" });

figma.ui.onmessage = async (msg: { type: string; payload?: IRDocument }) => {
  if (msg.type === "IMPORT_IR" && msg.payload) {
    try {
      const optimized = optimizeDocument(msg.payload);
      await buildFigmaDocument(optimized);
      figma.notify("Imported HTML design into Figma!");
      figma.ui.postMessage({ type: "IMPORT_DONE" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      figma.notify(`Import failed: ${message}`, { error: true });
      figma.ui.postMessage({ type: "IMPORT_ERROR", error: message });
    }
  }
};
