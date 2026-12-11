import type {
  IRAsset,
  IRDocument,
  IRFrameNode,
  IRImageNode,
  IRNode,
  IRTextNode,
  IRVectorNode,
} from "@h2f/ir-schema";
import {
  deriveLayerName,
  parseBoxSides,
  parseColor,
  parseCornerRadius,
  parseEffects,
  parseFills,
  parsePx,
  parseStrokes,
} from "./css-parser.js";

let nodeCounter = 0;
function nextId(): string {
  nodeCounter += 1;
  return `n_${nodeCounter}`;
}

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `a_${(hash >>> 0).toString(16)}`;
}

function mapTextAlign(align: string): IRTextNode["textAlignHorizontal"] {
  if (align === "center") return "CENTER";
  if (align === "right" || align === "end") return "RIGHT";
  if (align === "justify") return "JUSTIFIED";
  return "LEFT";
}

function extractTextNode(
  textNode: Text,
  parentStyle: CSSStyleDeclaration,
  rootRect: DOMRect
): IRTextNode | null {
  const rawText = textNode.textContent?.replace(/\s+/g, " ").trim() ?? "";
  if (!rawText) return null;

  const range = document.createRange();
  range.selectNodeContents(textNode);
  const rect = range.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const color = parseColor(parentStyle.color) ?? { r: 0, g: 0, b: 0, a: 1 };
  const fontSize = parsePx(parentStyle.fontSize) || 14;
  const lineHeightRaw = parentStyle.lineHeight;
  const lineHeightPx =
    lineHeightRaw && lineHeightRaw !== "normal" ? parsePx(lineHeightRaw) : null;
  const fontWeight = Number.parseInt(parentStyle.fontWeight, 10) || 400;
  const fontFamily =
    parentStyle.fontFamily.split(",")[0]?.replace(/['"]/g, "").trim() || "Inter";

  return {
    id: nextId(),
    type: "TEXT",
    name: rawText.slice(0, 32),
    tag: "#text",
    bounds: {
      x: rect.left - rootRect.left,
      y: rect.top - rootRect.top,
      width: rect.width,
      height: rect.height,
    },
    opacity: Number.parseFloat(parentStyle.opacity) || 1,
    visible: true,
    blendMode: parentStyle.mixBlendMode || "normal",
    zIndex: "auto",
    positionType: "static",
    layoutPositioning: "AUTO",
    sizing: { horizontal: "HUG", vertical: "HUG" },
    rawCss: {
      display: "inline",
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      overflowX: "visible",
      overflowY: "visible",
    },
    characters: rawText,
    textAlignHorizontal: mapTextAlign(parentStyle.textAlign),
    runs: [
      {
        start: 0,
        end: rawText.length,
        fontFamily,
        fontWeight,
        fontStyle: parentStyle.fontStyle === "italic" ? "italic" : "normal",
        fontSize,
        lineHeightPx,
        letterSpacingPx: parsePx(parentStyle.letterSpacing),
        color,
        decoration: parentStyle.textDecorationLine.includes("underline")
          ? "UNDERLINE"
          : parentStyle.textDecorationLine.includes("line-through")
            ? "STRIKETHROUGH"
            : "NONE",
      },
    ],
  };
}

function walkElement(
  el: Element,
  rootRect: DOMRect,
  assets: Record<string, IRAsset>
): IRNode | null {
  const style = window.getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") return null;

  const rect = el.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) return null;

  const tag = el.tagName.toLowerCase();
  if (tag === "script" || tag === "style" || tag === "noscript" || tag === "meta") {
    return null;
  }

  const baseBounds = {
    x: rect.left - rootRect.left,
    y: rect.top - rootRect.top,
    width: rect.width,
    height: rect.height,
  };

  const zIndexParsed = Number.parseInt(style.zIndex, 10);
  const positionType = (["static", "relative", "absolute", "fixed", "sticky"].includes(
    style.position
  )
    ? style.position
    : "static") as IRFrameNode["positionType"];

  const rawCss = {
    display: style.display,
    flexDirection: style.flexDirection,
    flexWrap: style.flexWrap,
    justifyContent: style.justifyContent,
    alignItems: style.alignItems,
    alignSelf: style.alignSelf,
    flexGrow: Number.parseFloat(style.flexGrow) || 0,
    flexShrink: Number.parseFloat(style.flexShrink) || 1,
    gap: {
      row: parsePx(style.rowGap),
      column: parsePx(style.columnGap),
    },
    padding: parseBoxSides(style, "padding"),
    margin: parseBoxSides(style, "margin"),
    overflowX: style.overflowX,
    overflowY: style.overflowY,
    transform: style.transform !== "none" ? style.transform : undefined,
  };

  if (tag === "svg") {
    const vectorNode: IRVectorNode = {
      id: nextId(),
      type: "VECTOR",
      name: deriveLayerName(el),
      tag,
      bounds: baseBounds,
      opacity: Number.parseFloat(style.opacity) || 1,
      visible: true,
      blendMode: style.mixBlendMode || "normal",
      zIndex: Number.isFinite(zIndexParsed) ? zIndexParsed : "auto",
      positionType,
      layoutPositioning:
        positionType === "absolute" || positionType === "fixed" ? "ABSOLUTE" : "AUTO",
      sizing: { horizontal: "FIXED", vertical: "FIXED" },
      rawCss,
      svgMarkup: el.outerHTML,
    };
    return vectorNode;
  }

  if (tag === "img") {
    const imgEl = el as HTMLImageElement;
    const src = imgEl.currentSrc || imgEl.src || "";
    const assetHash = hashString(src);
    if (src && !assets[assetHash]) {
      assets[assetHash] = {
        hash: assetHash,
        mimeType: "image/png",
        width: imgEl.naturalWidth || Math.round(rect.width),
        height: imgEl.naturalHeight || Math.round(rect.height),
        url: src,
      };
    }
    const imageNode: IRImageNode = {
      id: nextId(),
      type: "IMAGE",
      name: imgEl.alt?.trim() || deriveLayerName(el),
      tag,
      bounds: baseBounds,
      opacity: Number.parseFloat(style.opacity) || 1,
      visible: true,
      blendMode: style.mixBlendMode || "normal",
      zIndex: Number.isFinite(zIndexParsed) ? zIndexParsed : "auto",
      positionType,
      layoutPositioning:
        positionType === "absolute" || positionType === "fixed" ? "ABSOLUTE" : "AUTO",
      sizing: { horizontal: "FIXED", vertical: "FIXED" },
      rawCss,
      assetHash,
      scaleMode: style.objectFit === "contain" ? "FIT" : "FILL",
      cornerRadius: parseCornerRadius(style),
    };
    return imageNode;
  }

  const children: IRNode[] = [];
  const childNodes = el.shadowRoot ? el.shadowRoot.childNodes : el.childNodes;
  for (const child of Array.from(childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const txt = extractTextNode(child as Text, style, rootRect);
      if (txt) children.push(txt);
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const node = walkElement(child as Element, rootRect, assets);
      if (node) children.push(node);
    }
  }

  const frameNode: IRFrameNode = {
    id: nextId(),
    type: "FRAME",
    name: deriveLayerName(el),
    tag,
    bounds: baseBounds,
    opacity: Number.parseFloat(style.opacity) || 1,
    visible: true,
    blendMode: style.mixBlendMode || "normal",
    zIndex: Number.isFinite(zIndexParsed) ? zIndexParsed : "auto",
    positionType,
    layoutPositioning:
      positionType === "absolute" || positionType === "fixed" ? "ABSOLUTE" : "AUTO",
    sizing: {
      horizontal: "FIXED",
      vertical: "FIXED",
      minWidth: parsePx(style.minWidth) || undefined,
      maxWidth: parsePx(style.maxWidth) || undefined,
    },
    rawCss,
    clipsContent: style.overflowX === "hidden" || style.overflowY === "hidden",
    fills: parseFills(style),
    strokes: parseStrokes(style),
    cornerRadius: parseCornerRadius(style),
    effects: parseEffects(style),
    autoLayout: null,
    children,
  };

  return frameNode;
}

export function extractDocument(rootElement: Element = document.body): IRDocument {
  nodeCounter = 0;
  const assets: Record<string, IRAsset> = {};
  const rootRect = rootElement.getBoundingClientRect();
  const rootNode = walkElement(rootElement, rootRect, assets);

  if (!rootNode || rootNode.type !== "FRAME") {
    throw new Error("Root element could not be extracted as an IRFrameNode.");
  }

  const prefersDark =
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches;

  return {
    version: "1.0",
    meta: {
      url: typeof window !== "undefined" ? window.location.href : undefined,
      title: typeof document !== "undefined" ? document.title : "Untitled",
      viewport: {
        width: typeof window !== "undefined" ? window.innerWidth : Math.round(rootRect.width),
        height: typeof window !== "undefined" ? window.innerHeight : Math.round(rootRect.height),
        deviceScaleFactor: typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
      },
      theme: prefersDark ? "dark" : "light",
      direction:
        window.getComputedStyle(document.documentElement).direction === "rtl" ? "rtl" : "ltr",
      capturedAt: new Date().toISOString(),
    },
    root: rootNode,
    assets,
    tokens: {
      colors: {},
      spacing: {},
      radii: {},
      typography: {},
    },
  };
}
