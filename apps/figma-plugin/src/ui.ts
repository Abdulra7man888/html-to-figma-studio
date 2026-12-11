import { extractDocument } from "@h2f/dom-extractor";
import type { IRAsset } from "@h2f/ir-schema";

const htmlInput = document.getElementById("htmlInput") as HTMLTextAreaElement;
const fileInput = document.getElementById("fileInput") as HTMLInputElement;
const viewportSelect = document.getElementById("viewport") as HTMLSelectElement;
const autoLayoutToggle = document.getElementById("autoLayoutToggle") as HTMLInputElement;
const importBtn = document.getElementById("importBtn") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLDivElement;

window.onmessage = (event: MessageEvent) => {
  const msg = event.data?.pluginMessage;
  if (!msg) return;
  if (msg.type === "IMPORT_DONE") {
    statusEl.textContent = "Import complete.";
    importBtn.disabled = false;
  } else if (msg.type === "IMPORT_ERROR") {
    statusEl.textContent = `Error: ${msg.error}`;
    importBtn.disabled = false;
  }
};

fileInput.addEventListener("change", async () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  htmlInput.value = await file.text();
  statusEl.textContent = `Loaded ${file.name}`;
});

async function fetchImageAssets(
  assets: Record<string, IRAsset>
): Promise<Record<string, Uint8Array>> {
  const result: Record<string, Uint8Array> = {};
  const entries = Object.entries(assets);

  await Promise.all(
    entries.map(async ([hash, asset]) => {
      if (!asset.url) return;
      try {
        const res = await fetch(asset.url);
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        result[hash] = new Uint8Array(buf);
      } catch {
        // Ignore CORS-blocked assets in local mode
      }
    })
  );

  return result;
}

function wrapHtmlIfSnippet(raw: string): string {
  const trimmed = raw.trim();
  if (/^<!doctype\s+html/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return raw;
  }
  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <style>
      html, body { margin: 0; padding: 0; }
      *, *::before, *::after { box-sizing: border-box; }
    </style>
  </head>
  <body>${raw}</body>
</html>`;
}

importBtn.addEventListener("click", () => {
  statusEl.textContent = "Rendering HTML in isolated viewport...";
  importBtn.disabled = true;

  const width = Number(viewportSelect.value);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-99999px";
  iframe.style.top = "0";
  iframe.style.width = `${width}px`;
  iframe.style.height = "900px";
  iframe.style.border = "none";
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentDocument;
  if (!iframeDoc) {
    statusEl.textContent = "Failed to initialize sandboxed iframe.";
    importBtn.disabled = false;
    iframe.remove();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(wrapHtmlIfSnippet(htmlInput.value));
  iframeDoc.close();

  setTimeout(async () => {
    try {
      if (iframeDoc.fonts?.ready) {
        await iframeDoc.fonts.ready;
      }
      statusEl.textContent = "Extracting DOM & styles...";
      const irDoc = extractDocument(iframeDoc.body);
      irDoc.meta.viewport.width = width;

      statusEl.textContent = "Fetching image assets...";
      const images = await fetchImageAssets(irDoc.assets);

      statusEl.textContent = "Building Figma layers...";
      parent.postMessage(
        {
          pluginMessage: {
            type: "IMPORT_IR",
            payload: irDoc,
            images,
            useAutoLayout: autoLayoutToggle.checked,
          },
        },
        "*"
      );
    } catch (err) {
      statusEl.textContent = `Extraction error: ${err instanceof Error ? err.message : String(err)}`;
      importBtn.disabled = false;
    } finally {
      iframe.remove();
    }
  }, 200);
});
