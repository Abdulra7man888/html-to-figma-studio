import type { IRColor, IRDocument, IRFrameNode, IRNode } from "@h2f/ir-schema";

function rgbaToCss(c: IRColor): string {
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  const a = Number(c.a.toFixed(2));
  return a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderNode(node: IRNode, indent = 0): string {
  const pad = "  ".repeat(indent);

  if (node.type === "TEXT") {
    const run = node.runs[0];
    const styles: string[] = [];
    if (run) {
      styles.push(`font-family:${run.fontFamily},sans-serif`);
      styles.push(`font-size:${run.fontSize}px`);
      styles.push(`font-weight:${run.fontWeight}`);
      styles.push(`color:${rgbaToCss(run.color)}`);
      if (run.lineHeightPx) styles.push(`line-height:${run.lineHeightPx}px`);
    }
    return `${pad}<p style="${styles.join(";")}">${escapeHtml(node.characters)}</p>`;
  }

  if (node.type === "VECTOR") {
    return `${pad}${node.svgMarkup}`;
  }

  if (node.type === "IMAGE") {
    return `${pad}<div style="width:${Math.round(node.bounds.width)}px;height:${Math.round(
      node.bounds.height
    )}px;border-radius:${node.cornerRadius[0]}px;background:#e5e7eb;" data-asset="${
      node.assetHash
    }"></div>`;
  }

  return renderFrame(node, indent);
}

function renderFrame(frame: IRFrameNode, indent = 0): string {
  const pad = "  ".repeat(indent);
  const classes: string[] = [];
  const styles: string[] = [];

  if (frame.autoLayout) {
    classes.push("flex");
    classes.push(frame.autoLayout.mode === "HORIZONTAL" ? "flex-row" : "flex-col");
    if (frame.autoLayout.wrap === "WRAP") classes.push("flex-wrap");
    if (frame.autoLayout.itemSpacing > 0) {
      styles.push(`gap:${frame.autoLayout.itemSpacing}px`);
    }
    const p = frame.autoLayout.padding;
    if (p.top || p.right || p.bottom || p.left) {
      styles.push(`padding:${p.top}px ${p.right}px ${p.bottom}px ${p.left}px`);
    }
  } else {
    styles.push(`width:${Math.round(frame.bounds.width)}px`);
    styles.push(`min-height:${Math.round(frame.bounds.height)}px`);
  }

  const solidFill = frame.fills.find((f) => f.type === "SOLID");
  if (solidFill && solidFill.type === "SOLID") {
    styles.push(`background:${rgbaToCss(solidFill.color)}`);
  }

  if (frame.cornerRadius[0] > 0) {
    styles.push(`border-radius:${frame.cornerRadius[0]}px`);
  }

  if (frame.strokes.length > 0) {
    const s = frame.strokes[0];
    styles.push(`border:${s.weight}px solid ${rgbaToCss(s.color)}`);
  }

  const tag = ["header", "nav", "main", "section", "footer", "button", "a"].includes(frame.tag)
    ? frame.tag
    : "div";
  const classAttr = classes.length > 0 ? ` class="${classes.join(" ")}"` : "";
  const styleAttr = styles.length > 0 ? ` style="${styles.join(";")}"` : "";

  if (frame.children.length === 0) {
    return `${pad}<${tag}${classAttr}${styleAttr}></${tag}>`;
  }

  const inner = frame.children.map((c) => renderNode(c, indent + 1)).join("\n");
  return `${pad}<${tag}${classAttr}${styleAttr}>\n${inner}\n${pad}</${tag}>`;
}

export function exportDocumentToHtml(doc: IRDocument): string {
  const bodyHtml = renderFrame(doc.root, 2);
  return `<!doctype html>
<html lang="en" dir="${doc.meta.direction}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(doc.meta.title)}</title>
    <script src="https://cdn.tailwindcss.com"></script>
  </head>
  <body>
${bodyHtml}
  </body>
</html>`;
}
