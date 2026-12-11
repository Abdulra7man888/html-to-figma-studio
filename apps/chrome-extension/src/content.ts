import { extractDocument } from "@h2f/dom-extractor";
import { optimizeDocument } from "@h2f/layout-optimizer";
import type { IRDocument } from "@h2f/ir-schema";

let pickerActive = false;
let highlightBox: HTMLDivElement | null = null;

function ensureHighlightBox(): HTMLDivElement {
  if (highlightBox) return highlightBox;
  const box = document.createElement("div");
  box.style.position = "fixed";
  box.style.pointerEvents = "none";
  box.style.zIndex = "2147483647";
  box.style.border = "2px solid #2563eb";
  box.style.background = "rgba(37, 99, 235, 0.12)";
  box.style.borderRadius = "4px";
  box.style.transition = "all 60ms ease";
  document.documentElement.appendChild(box);
  highlightBox = box;
  return box;
}

function stopPicker(): void {
  pickerActive = false;
  highlightBox?.remove();
  highlightBox = null;
  document.removeEventListener("mousemove", onMouseMove, true);
  document.removeEventListener("click", onClickElement, true);
  document.removeEventListener("keydown", onKeyDown, true);
}

function onMouseMove(e: MouseEvent): void {
  if (!pickerActive) return;
  const target = e.target as Element | null;
  if (!target || target === highlightBox) return;
  const rect = target.getBoundingClientRect();
  const box = ensureHighlightBox();
  box.style.left = `${rect.left}px`;
  box.style.top = `${rect.top}px`;
  box.style.width = `${rect.width}px`;
  box.style.height = `${rect.height}px`;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    stopPicker();
  }
}

function captureAndDownload(root: Element, suffix: string): IRDocument {
  const raw = extractDocument(root);
  const optimized = optimizeDocument(raw);
  const blob = new Blob([JSON.stringify(optimized, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(document.title || "capture").replace(/[^a-z0-9-_]+/gi, "_")}_${suffix}.h2f.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return optimized;
}

function onClickElement(e: MouseEvent): void {
  if (!pickerActive) return;
  e.preventDefault();
  e.stopPropagation();
  const target = e.target as Element | null;
  stopPicker();
  if (target) {
    captureAndDownload(target, "selection");
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === "CAPTURE_FULL_PAGE") {
    try {
      const doc = captureAndDownload(document.body, "fullpage");
      sendResponse({ ok: true, title: doc.meta.title });
    } catch (err) {
      sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
    }
    return true;
  }

  if (msg?.type === "START_ELEMENT_PICKER") {
    pickerActive = true;
    document.addEventListener("mousemove", onMouseMove, true);
    document.addEventListener("click", onClickElement, true);
    document.addEventListener("keydown", onKeyDown, true);
    sendResponse({ ok: true });
    return true;
  }

  return false;
});
