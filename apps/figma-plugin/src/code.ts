import type { IRDocument } from "@h2f/ir-schema";
import { optimizeDocument } from "@h2f/layout-optimizer";
import { buildFigmaDocument, type ImageBytesMap } from "@h2f/figma-builder";

figma.showUI(__html__, { width: 460, height: 620, title: "HTML-to-Figma Studio" });

interface ImportMessage {
  type: "IMPORT_IR";
  payload: IRDocument;
  images?: ImageBytesMap;
  useAutoLayout?: boolean;
}

figma.ui.onmessage = async (msg: ImportMessage) => {
  if (msg.type === "IMPORT_IR" && msg.payload) {
    try {
      const doc = msg.useAutoLayout === false ? msg.payload : optimizeDocument(msg.payload);
      await buildFigmaDocument(doc, msg.images ?? {});
      figma.notify("Imported HTML design into Figma!");
      figma.ui.postMessage({ type: "IMPORT_DONE" });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      figma.notify(`Import failed: ${message}`, { error: true });
      figma.ui.postMessage({ type: "IMPORT_ERROR", error: message });
    }
  }
};
