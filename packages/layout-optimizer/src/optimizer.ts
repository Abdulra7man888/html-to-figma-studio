import type {
  IRAutoLayout,
  IRColor,
  IRDesignTokens,
  IRDocument,
  IRFrameNode,
  IRNode,
} from "@h2f/ir-schema";

function mapPrimaryAlign(justify?: string): IRAutoLayout["primaryAxisAlign"] {
  if (justify === "center") return "CENTER";
  if (justify === "flex-end" || justify === "end") return "MAX";
  if (
    justify === "space-between" ||
    justify === "space-around" ||
    justify === "space-evenly"
  ) {
    return "SPACE_BETWEEN";
  }
  return "MIN";
}

function mapCounterAlign(align?: string): IRAutoLayout["counterAxisAlign"] {
  if (align === "center") return "CENTER";
  if (align === "flex-end" || align === "end") return "MAX";
  if (align === "baseline") return "BASELINE";
  return "MIN";
}

function sortByPaintOrder(children: IRNode[]): IRNode[] {
  return [...children].sort((a, b) => {
    const za = a.zIndex === "auto" ? 0 : a.zIndex;
    const zb = b.zIndex === "auto" ? 0 : b.zIndex;
    return za - zb;
  });
}

function isCollapsibleWrapper(node: IRFrameNode): boolean {
  if (node.fills.length > 0 || node.strokes.length > 0 || node.effects.length > 0) {
    return false;
  }
  if (node.clipsContent || node.opacity < 1 || node.positionType !== "static") {
    return false;
  }
  const p = node.rawCss.padding;
  if (p.top > 0 || p.right > 0 || p.bottom > 0 || p.left > 0) {
    return false;
  }
  if (node.rawCss.display.includes("flex") || node.rawCss.display.includes("grid")) {
    return false;
  }
  return node.children.length === 1;
}

function inferAutoLayout(frame: IRFrameNode, direction: "ltr" | "rtl"): IRAutoLayout | null {
  const { display, flexDirection, flexWrap, justifyContent, alignItems, gap, padding } =
    frame.rawCss;

  if (display === "flex" || display === "inline-flex") {
    const isRow = !flexDirection || flexDirection.startsWith("row");
    if (isRow && direction === "rtl") {
      frame.children.reverse();
    }
    return {
      mode: isRow ? "HORIZONTAL" : "VERTICAL",
      wrap: flexWrap === "wrap" ? "WRAP" : "NO_WRAP",
      itemSpacing: isRow ? (gap?.column ?? 0) : (gap?.row ?? 0),
      counterAxisSpacing: isRow ? (gap?.row ?? 0) : (gap?.column ?? 0),
      padding:
        direction === "rtl"
          ? { top: padding.top, right: padding.left, bottom: padding.bottom, left: padding.right }
          : padding,
      primaryAxisAlign: mapPrimaryAlign(justifyContent),
      counterAxisAlign: mapCounterAlign(alignItems),
    };
  }

  if (display === "grid" || display === "inline-grid") {
    return {
      mode: "GRID",
      wrap: "NO_WRAP",
      itemSpacing: gap?.column ?? 0,
      counterAxisSpacing: gap?.row ?? 0,
      padding,
      primaryAxisAlign: mapPrimaryAlign(justifyContent),
      counterAxisAlign: mapCounterAlign(alignItems),
    };
  }

  const flowChildren = frame.children.filter((c) => c.layoutPositioning === "AUTO");
  if (display === "block" && flowChildren.length >= 2) {
    const deltas: number[] = [];
    for (let i = 1; i < flowChildren.length; i += 1) {
      const prev = flowChildren[i - 1];
      const curr = flowChildren[i];
      const delta = curr.bounds.y - (prev.bounds.y + prev.bounds.height);
      if (delta < -1) return null; // Overlapping children -> keep absolute
      deltas.push(Math.max(0, Math.round(delta)));
    }
    const minDelta = Math.min(...deltas);
    const maxDelta = Math.max(...deltas);
    if (maxDelta - minDelta <= 2) {
      return {
        mode: "VERTICAL",
        wrap: "NO_WRAP",
        itemSpacing: minDelta,
        padding,
        primaryAxisAlign: "MIN",
        counterAxisAlign: "MIN",
      };
    }
  }

  return null;
}

function applyChildSizing(parent: IRFrameNode): void {
  if (!parent.autoLayout) return;
  const innerWidth =
    parent.bounds.width - parent.autoLayout.padding.left - parent.autoLayout.padding.right;

  for (const child of parent.children) {
    if (child.layoutPositioning === "ABSOLUTE") continue;

    if (parent.autoLayout.mode === "HORIZONTAL") {
      if ((child.rawCss.flexGrow ?? 0) > 0) {
        child.sizing.horizontal = "FILL";
      }
      if (child.rawCss.alignSelf === "stretch" || parent.rawCss.alignItems === "stretch") {
        child.sizing.vertical = "FILL";
      }
    } else if (parent.autoLayout.mode === "VERTICAL") {
      if ((child.rawCss.flexGrow ?? 0) > 0) {
        child.sizing.vertical = "FILL";
      }
      if (
        child.rawCss.alignSelf === "stretch" ||
        Math.abs(child.bounds.width - innerWidth) <= 1
      ) {
        child.sizing.horizontal = "FILL";
      }
    }
  }
}

function optimizeNode(node: IRNode, direction: "ltr" | "rtl"): IRNode {
  if (node.type !== "FRAME") return node;

  // Bottom-up pass on children
  const optimizedChildren: IRNode[] = [];
  for (const child of sortByPaintOrder(node.children)) {
    const opt = optimizeNode(child, direction);
    if (opt.type === "FRAME" && isCollapsibleWrapper(opt)) {
      optimizedChildren.push(...opt.children);
    } else {
      optimizedChildren.push(opt);
    }
  }

  node.children = optimizedChildren;
  node.autoLayout = inferAutoLayout(node, direction);
  applyChildSizing(node);

  return node;
}

function colorKey(c: IRColor): string {
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  const a = Math.round(c.a * 100);
  return `rgba_${r}_${g}_${b}_${a}`;
}

function extractTokensAndComponents(root: IRFrameNode): IRDesignTokens {
  const colorCounts = new Map<string, { color: IRColor; count: number }>();
  const spacingCounts = new Map<number, number>();
  const radiiCounts = new Map<number, number>();
  const structureCounts = new Map<string, IRFrameNode[]>();

  function visit(node: IRNode): void {
    if (node.type === "FRAME") {
      for (const fill of node.fills) {
        if (fill.type === "SOLID") {
          const key = colorKey(fill.color);
          const entry = colorCounts.get(key);
          colorCounts.set(key, { color: fill.color, count: (entry?.count ?? 0) + 1 });
        }
      }
      if (node.autoLayout && node.autoLayout.itemSpacing > 0) {
        const s = Math.round(node.autoLayout.itemSpacing);
        spacingCounts.set(s, (spacingCounts.get(s) ?? 0) + 1);
      }
      const r = Math.round(node.cornerRadius[0]);
      if (r > 0) {
        radiiCounts.set(r, (radiiCounts.get(r) ?? 0) + 1);
      }
      if (node.children.length >= 2) {
        const sig = `${node.tag}|${node.autoLayout?.mode ?? "ABS"}|${node.children
          .map((c) => c.type)
          .join(",")}`;
        const list = structureCounts.get(sig) ?? [];
        list.push(node);
        structureCounts.set(sig, list);
      }
      for (const child of node.children) visit(child);
    }
  }

  visit(root);

  const tokens: IRDesignTokens = {
    colors: {},
    spacing: {},
    radii: {},
    typography: {},
  };

  let colorIdx = 1;
  for (const [, { color, count }] of colorCounts) {
    if (count >= 3) {
      tokens.colors[`color-${colorIdx}`] = color;
      colorIdx += 1;
    }
  }

  let spaceIdx = 1;
  for (const [val, count] of spacingCounts) {
    if (count >= 3) {
      tokens.spacing[`space-${spaceIdx}`] = val;
      spaceIdx += 1;
    }
  }

  let radiusIdx = 1;
  for (const [val, count] of radiiCounts) {
    if (count >= 3) {
      tokens.radii[`radius-${radiusIdx}`] = val;
      radiusIdx += 1;
    }
  }

  let compIdx = 1;
  for (const [, nodes] of structureCounts) {
    if (nodes.length >= 2) {
      const hash = `comp_${compIdx}`;
      compIdx += 1;
      for (const n of nodes) {
        n.componentHash = hash;
      }
    }
  }

  return tokens;
}

export function optimizeDocument(doc: IRDocument): IRDocument {
  const optimizedRoot = optimizeNode(doc.root, doc.meta.direction) as IRFrameNode;
  const tokens = extractTokensAndComponents(optimizedRoot);
  return {
    ...doc,
    root: optimizedRoot,
    tokens,
  };
}
