import type { IRBoxSides, IRColor, IREffect, IRPaint, IRStroke } from "@h2f/ir-schema";

export function parsePx(value: string | null | undefined): number {
  if (!value || value === "auto" || value === "normal" || value === "none") return 0;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function parseColor(cssColor: string | null | undefined): IRColor | null {
  if (!cssColor || cssColor === "transparent" || cssColor === "none") return null;
  const match = cssColor.match(
    /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)/i
  );
  if (!match) return null;
  const r = Math.min(255, Math.max(0, Number.parseFloat(match[1]))) / 255;
  const g = Math.min(255, Math.max(0, Number.parseFloat(match[2]))) / 255;
  const b = Math.min(255, Math.max(0, Number.parseFloat(match[3]))) / 255;
  let a = 1;
  if (match[4] !== undefined) {
    a = match[4].endsWith("%")
      ? Number.parseFloat(match[4]) / 100
      : Number.parseFloat(match[4]);
  }
  if (a <= 0) return null;
  return { r, g, b, a };
}

export function parseBoxSides(
  style: CSSStyleDeclaration,
  prefix: "padding" | "margin"
): IRBoxSides {
  return {
    top: parsePx(style.getPropertyValue(`${prefix}-top`)),
    right: parsePx(style.getPropertyValue(`${prefix}-right`)),
    bottom: parsePx(style.getPropertyValue(`${prefix}-bottom`)),
    left: parsePx(style.getPropertyValue(`${prefix}-left`)),
  };
}

export function parseCornerRadius(
  style: CSSStyleDeclaration
): [number, number, number, number] {
  return [
    parsePx(style.borderTopLeftRadius),
    parsePx(style.borderTopRightRadius),
    parsePx(style.borderBottomRightRadius),
    parsePx(style.borderBottomLeftRadius),
  ];
}

export function parseFills(style: CSSStyleDeclaration): IRPaint[] {
  const fills: IRPaint[] = [];
  const bg = parseColor(style.backgroundColor);
  if (bg) {
    fills.push({ type: "SOLID", color: bg, opacity: bg.a, visible: true });
  }
  return fills;
}

export function parseStrokes(style: CSSStyleDeclaration): IRStroke[] {
  const topW = parsePx(style.borderTopWidth);
  const rightW = parsePx(style.borderRightWidth);
  const bottomW = parsePx(style.borderBottomWidth);
  const leftW = parsePx(style.borderLeftWidth);
  const maxW = Math.max(topW, rightW, bottomW, leftW);
  if (maxW <= 0) return [];

  const color =
    (topW > 0 ? parseColor(style.borderTopColor) : null) ??
    (rightW > 0 ? parseColor(style.borderRightColor) : null) ??
    (bottomW > 0 ? parseColor(style.borderBottomColor) : null) ??
    (leftW > 0 ? parseColor(style.borderLeftColor) : null);
  if (!color) return [];

  return [
    {
      color,
      weight: maxW,
      align: "INSIDE",
      sides: { top: topW, right: rightW, bottom: bottomW, left: leftW },
    },
  ];
}

export function parseEffects(style: CSSStyleDeclaration): IREffect[] {
  const effects: IREffect[] = [];
  if (style.boxShadow && style.boxShadow !== "none") {
    const parts = style.boxShadow.split(/,(?![^(]*\))/);
    for (const part of parts) {
      const trimmed = part.trim();
      const inset = trimmed.startsWith("inset");
      const colorMatch = trimmed.match(/rgba?\([^)]+\)/i);
      const color = parseColor(colorMatch?.[0]) ?? { r: 0, g: 0, b: 0, a: 0.2 };
      const cleaned = trimmed.replace(/inset/i, "").replace(/rgba?\([^)]+\)/i, "").trim();
      const nums = cleaned.split(/\s+/).map(parsePx);
      if (nums.length >= 2) {
        effects.push({
          type: inset ? "INNER_SHADOW" : "DROP_SHADOW",
          color,
          offset: { x: nums[0] ?? 0, y: nums[1] ?? 0 },
          radius: nums[2] ?? 0,
          spread: nums[3] ?? 0,
          visible: true,
        });
      }
    }
  }
  return effects;
}

export function deriveLayerName(el: Element): string {
  const aria = el.getAttribute("aria-label")?.trim();
  if (aria) return aria.slice(0, 48);

  const id = el.getAttribute("id")?.trim();
  if (id) return `#${id}`.slice(0, 48);

  const tag = el.tagName.toLowerCase();
  const classList = Array.from(el.classList).filter((c) => !c.includes(":") && c.length < 32);
  if (classList.length > 0) {
    return `${tag}.${classList[0]}`.slice(0, 48);
  }
  return tag;
}
