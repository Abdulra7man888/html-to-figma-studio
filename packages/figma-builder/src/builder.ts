import type {
  IRColor,
  IRDocument,
  IREffect,
  IRFrameNode,
  IRNode,
  IRPaint,
  IRTextNode,
} from "@h2f/ir-schema";
import { createDesignSystem } from "./design-system.js";

export type ImageBytesMap = Record<string, Uint8Array>;

function toFigmaRGB(c: IRColor): RGB {
  return { r: c.r, g: c.g, b: c.b };
}

function toFigmaRGBA(c: IRColor): RGBA {
  return { r: c.r, g: c.g, b: c.b, a: c.a };
}

function mapPaints(paints: IRPaint[]): Paint[] {
  const result: Paint[] = [];
  for (const p of paints) {
    if (p.type === "SOLID") {
      result.push({
        type: "SOLID",
        color: toFigmaRGB(p.color),
        opacity: p.opacity ?? p.color.a,
        visible: p.visible ?? true,
      });
    }
  }
  return result;
}

function mapEffects(effects: IREffect[]): Effect[] {
  const result: Effect[] = [];
  for (const e of effects) {
    if (e.type === "DROP_SHADOW" || e.type === "INNER_SHADOW") {
      result.push({
        type: e.type,
        color: toFigmaRGBA(e.color),
        offset: e.offset,
        radius: e.radius,
        spread: e.spread,
        visible: e.visible ?? true,
        blendMode: "NORMAL",
      });
    } else if (e.type === "LAYER_BLUR" || e.type === "BACKGROUND_BLUR") {
      result.push({
        type: e.type,
        blurType: "NORMAL",
        radius: e.radius,
        visible: e.visible ?? true,
      });
    }
  }
  return result;
}

function mapFontStyle(weight: number, style: "normal" | "italic"): string {
  const isItalic = style === "italic";
  if (weight >= 700) return isItalic ? "Bold Italic" : "Bold";
  if (weight >= 600) return isItalic ? "Semi Bold Italic" : "Semi Bold";
  if (weight >= 500) return isItalic ? "Medium Italic" : "Medium";
  if (weight <= 300) return isItalic ? "Light Italic" : "Light";
  return isItalic ? "Italic" : "Regular";
}

async function loadFontSafe(family: string, style: string): Promise<FontName> {
  const primary: FontName = { family, style };
  try {
    await figma.loadFontAsync(primary);
    return primary;
  } catch {
    const fallback: FontName = { family: "Inter", style: "Regular" };
    await figma.loadFontAsync(fallback);
    return fallback;
  }
}

async function buildTextNode(node: IRTextNode): Promise<TextNode> {
  const text = figma.createText();
  text.name = node.name;
  text.opacity = node.opacity;
  text.visible = node.visible;

  const firstRun = node.runs[0];
  const baseFont = await loadFontSafe(
    firstRun?.fontFamily ?? "Inter",
    mapFontStyle(firstRun?.fontWeight ?? 400, firstRun?.fontStyle ?? "normal")
  );
  text.fontName = baseFont;
  text.characters = node.characters;
  text.textAlignHorizontal = node.textAlignHorizontal;

  for (const run of node.runs) {
    const start = Math.max(0, Math.min(run.start, node.characters.length));
    const end = Math.max(start, Math.min(run.end, node.characters.length));
    if (end <= start) continue;

    const runFont = await loadFontSafe(
      run.fontFamily,
      mapFontStyle(run.fontWeight, run.fontStyle)
    );
    text.setRangeFontName(start, end, runFont);
    text.setRangeFontSize(start, end, run.fontSize);
    text.setRangeFills(start, end, [
      {
        type: "SOLID",
        color: toFigmaRGB(run.color),
        opacity: run.color.a,
      },
    ]);
    if (run.lineHeightPx) {
      text.setRangeLineHeight(start, end, { unit: "PIXELS", value: run.lineHeightPx });
    }
    if (run.letterSpacingPx) {
      text.setRangeLetterSpacing(start, end, { unit: "PIXELS", value: run.letterSpacingPx });
    }
    if (run.decoration !== "NONE") {
      text.setRangeTextDecoration(start, end, run.decoration);
    }
  }

  text.textAutoResize = "WIDTH_AND_HEIGHT";
  return text;
}

async function buildNode(
  node: IRNode,
  imageBytes: ImageBytesMap,
  parentBounds?: IRFrameNode["bounds"]
): Promise<SceneNode> {
  if (node.type === "TEXT") {
    const text = await buildTextNode(node);
    if (parentBounds) {
      text.x = node.bounds.x - parentBounds.x;
      text.y = node.bounds.y - parentBounds.y;
    }
    return text;
  }

  if (node.type === "VECTOR") {
    try {
      const svgNode = figma.createNodeFromSvg(node.svgMarkup);
      svgNode.name = node.name;
      svgNode.resize(Math.max(1, node.bounds.width), Math.max(1, node.bounds.height));
      if (parentBounds) {
        svgNode.x = node.bounds.x - parentBounds.x;
        svgNode.y = node.bounds.y - parentBounds.y;
      }
      return svgNode;
    } catch {
      const fallback = figma.createRectangle();
      fallback.name = `${node.name} (svg-fallback)`;
      fallback.resize(Math.max(1, node.bounds.width), Math.max(1, node.bounds.height));
      return fallback;
    }
  }

  if (node.type === "IMAGE") {
    const rect = figma.createRectangle();
    rect.name = node.name;
    rect.resize(Math.max(1, node.bounds.width), Math.max(1, node.bounds.height));
    rect.topLeftRadius = node.cornerRadius[0];
    rect.topRightRadius = node.cornerRadius[1];
    rect.bottomRightRadius = node.cornerRadius[2];
    rect.bottomLeftRadius = node.cornerRadius[3];

    const bytes = imageBytes[node.assetHash];
    if (bytes && bytes.length > 0) {
      try {
        const img = figma.createImage(bytes);
        rect.fills = [
          {
            type: "IMAGE",
            imageHash: img.hash,
            scaleMode: node.scaleMode,
          },
        ];
      } catch {
        rect.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.92 } }];
      }
    } else {
      rect.fills = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.92 } }];
    }

    if (parentBounds) {
      rect.x = node.bounds.x - parentBounds.x;
      rect.y = node.bounds.y - parentBounds.y;
    }
    return rect;
  }

  const frame = figma.createFrame();
  frame.name = node.name;
  frame.resize(Math.max(1, node.bounds.width), Math.max(1, node.bounds.height));
  frame.opacity = node.opacity;
  frame.visible = node.visible;
  frame.clipsContent = node.clipsContent;
  frame.fills = mapPaints(node.fills);
  frame.effects = mapEffects(node.effects);

  frame.topLeftRadius = node.cornerRadius[0];
  frame.topRightRadius = node.cornerRadius[1];
  frame.bottomRightRadius = node.cornerRadius[2];
  frame.bottomLeftRadius = node.cornerRadius[3];

  if (node.strokes.length > 0) {
    const s = node.strokes[0];
    frame.strokes = [{ type: "SOLID", color: toFigmaRGB(s.color), opacity: s.color.a }];
    frame.strokeAlign = s.align;
    if (s.sides) {
      frame.strokeTopWeight = s.sides.top;
      frame.strokeRightWeight = s.sides.right;
      frame.strokeBottomWeight = s.sides.bottom;
      frame.strokeLeftWeight = s.sides.left;
    } else {
      frame.strokeWeight = s.weight;
    }
  }

  if (parentBounds) {
    frame.x = node.bounds.x - parentBounds.x;
    frame.y = node.bounds.y - parentBounds.y;
  }

  if (node.autoLayout && node.autoLayout.mode !== "GRID") {
    frame.layoutMode = node.autoLayout.mode;
    frame.layoutWrap = node.autoLayout.wrap;
    frame.itemSpacing = node.autoLayout.itemSpacing;
    frame.paddingTop = node.autoLayout.padding.top;
    frame.paddingRight = node.autoLayout.padding.right;
    frame.paddingBottom = node.autoLayout.padding.bottom;
    frame.paddingLeft = node.autoLayout.padding.left;
    frame.primaryAxisAlignItems = node.autoLayout.primaryAxisAlign;
    frame.counterAxisAlignItems = node.autoLayout.counterAxisAlign;
    frame.primaryAxisSizingMode = "FIXED";
    frame.counterAxisSizingMode = "FIXED";
  }

  for (const child of node.children) {
    const childScene = await buildNode(child, imageBytes, node.bounds);
    frame.appendChild(childScene);

    if (frame.layoutMode !== "NONE" && "layoutPositioning" in childScene) {
      if (child.layoutPositioning === "ABSOLUTE") {
        childScene.layoutPositioning = "ABSOLUTE";
        childScene.x = child.bounds.x - node.bounds.x;
        childScene.y = child.bounds.y - node.bounds.y;
      } else if ("layoutSizingHorizontal" in childScene) {
        if (child.type === "TEXT") {
          if (frame.layoutMode === "HORIZONTAL" && child.sizing.horizontal === "FILL") {
            childScene.layoutSizingHorizontal = "FILL";
          }
        } else {
          if (child.sizing.horizontal === "FILL") {
            childScene.layoutSizingHorizontal = "FILL";
          }
          if (child.sizing.vertical === "FILL") {
            childScene.layoutSizingVertical = "FILL";
          }
        }
      }
    }
  }

  return frame;
}

export async function buildFigmaDocument(
  doc: IRDocument,
  imageBytes: ImageBytesMap = {}
): Promise<FrameNode> {
  await createDesignSystem(doc);
  const rootFrame = (await buildNode(doc.root, imageBytes)) as FrameNode;
  rootFrame.name = `${doc.meta.title} (${doc.meta.viewport.width}px)`;
  figma.currentPage.appendChild(rootFrame);
  figma.viewport.scrollAndZoomIntoView([rootFrame]);
  return rootFrame;
}
