import test from "node:test";
import assert from "node:assert/strict";
import type { IRDocument, IRFrameNode } from "@h2f/ir-schema";
import { optimizeDocument } from "./optimizer.js";

function makeFrame(overrides: Partial<IRFrameNode> = {}): IRFrameNode {
  return {
    id: "n_1",
    type: "FRAME",
    name: "div",
    tag: "div",
    bounds: { x: 0, y: 0, width: 400, height: 200 },
    opacity: 1,
    visible: true,
    blendMode: "normal",
    zIndex: "auto",
    positionType: "static",
    layoutPositioning: "AUTO",
    sizing: { horizontal: "FIXED", vertical: "FIXED" },
    rawCss: {
      display: "block",
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      overflowX: "visible",
      overflowY: "visible",
    },
    clipsContent: false,
    fills: [],
    strokes: [],
    cornerRadius: [0, 0, 0, 0],
    effects: [],
    autoLayout: null,
    children: [],
    ...overrides,
  };
}

test("prunes redundant single-child wrapper div and infers flex auto-layout", () => {
  const leaf = makeFrame({
    id: "n_leaf",
    name: "card",
    fills: [{ type: "SOLID", color: { r: 1, g: 1, b: 1, a: 1 } }],
  });
  const wrapper = makeFrame({ id: "n_wrap", children: [leaf] });
  const root = makeFrame({
    id: "n_root",
    rawCss: {
      display: "flex",
      flexDirection: "row",
      gap: { row: 0, column: 16 },
      padding: { top: 12, right: 12, bottom: 12, left: 12 },
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      overflowX: "visible",
      overflowY: "visible",
    },
    children: [wrapper],
  });

  const doc: IRDocument = {
    version: "1.0",
    meta: {
      title: "Test",
      viewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
      theme: "light",
      direction: "ltr",
      capturedAt: new Date().toISOString(),
    },
    root,
    assets: {},
    tokens: { colors: {}, spacing: {}, radii: {}, typography: {} },
  };

  const result = optimizeDocument(doc);
  assert.equal(result.root.children.length, 1);
  assert.equal(result.root.children[0].id, "n_leaf");
  assert.equal(result.root.autoLayout?.mode, "HORIZONTAL");
  assert.equal(result.root.autoLayout?.itemSpacing, 16);
});
