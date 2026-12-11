import type { IRColor, IRDocument } from "@h2f/ir-schema";

function toFigmaRGBA(c: IRColor): RGBA {
  return { r: c.r, g: c.g, b: c.b, a: c.a };
}

export interface DesignSystemArtifacts {
  collection: VariableCollection | null;
  colorVariables: Map<string, Variable>;
  spacingVariables: Map<string, Variable>;
  radiusVariables: Map<string, Variable>;
  textStyles: Map<string, TextStyle>;
}

export async function createDesignSystem(doc: IRDocument): Promise<DesignSystemArtifacts> {
  const colorVariables = new Map<string, Variable>();
  const spacingVariables = new Map<string, Variable>();
  const radiusVariables = new Map<string, Variable>();
  const textStyles = new Map<string, TextStyle>();

  const hasTokens =
    Object.keys(doc.tokens.colors).length > 0 ||
    Object.keys(doc.tokens.spacing).length > 0 ||
    Object.keys(doc.tokens.radii).length > 0;

  let collection: VariableCollection | null = null;
  if (hasTokens) {
    collection = figma.variables.createVariableCollection(
      `Design Tokens (${doc.meta.title})`
    );
    const modeId = collection.modes[0].modeId;

    for (const [name, color] of Object.entries(doc.tokens.colors)) {
      const v = figma.variables.createVariable(`colors/${name}`, collection, "COLOR");
      v.setValueForMode(modeId, toFigmaRGBA(color));
      colorVariables.set(name, v);
    }

    for (const [name, value] of Object.entries(doc.tokens.spacing)) {
      const v = figma.variables.createVariable(`spacing/${name}`, collection, "FLOAT");
      v.setValueForMode(modeId, value);
      spacingVariables.set(name, v);
    }

    for (const [name, value] of Object.entries(doc.tokens.radii)) {
      const v = figma.variables.createVariable(`radii/${name}`, collection, "FLOAT");
      v.setValueForMode(modeId, value);
      radiusVariables.set(name, v);
    }
  }

  for (const [name, typo] of Object.entries(doc.tokens.typography)) {
    const style = figma.createTextStyle();
    style.name = `Typography/${name}`;
    style.fontSize = typo.fontSize;
    if (typo.lineHeightPx) {
      style.lineHeight = { unit: "PIXELS", value: typo.lineHeightPx };
    }
    try {
      const fontName: FontName = { family: typo.fontFamily, style: "Regular" };
      await figma.loadFontAsync(fontName);
      style.fontName = fontName;
    } catch {
      const fallback: FontName = { family: "Inter", style: "Regular" };
      await figma.loadFontAsync(fallback);
      style.fontName = fallback;
    }
    textStyles.set(name, style);
  }

  return {
    collection,
    colorVariables,
    spacingVariables,
    radiusVariables,
    textStyles,
  };
}

export class ComponentRegistry {
  private readonly masters = new Map<string, ComponentNode>();
  private sheetFrame: FrameNode | null = null;

  private ensureSheet(xOffset: number): FrameNode {
    if (this.sheetFrame) return this.sheetFrame;
    const sheet = figma.createFrame();
    sheet.name = "Extracted Components";
    sheet.layoutMode = "HORIZONTAL";
    sheet.layoutWrap = "WRAP";
    sheet.itemSpacing = 24;
    sheet.counterAxisSpacing = 24;
    sheet.paddingTop = 24;
    sheet.paddingRight = 24;
    sheet.paddingBottom = 24;
    sheet.paddingLeft = 24;
    sheet.primaryAxisSizingMode = "AUTO";
    sheet.counterAxisSizingMode = "AUTO";
    sheet.x = xOffset;
    sheet.y = 0;
    figma.currentPage.appendChild(sheet);
    this.sheetFrame = sheet;
    return sheet;
  }

  hasMaster(hash: string): boolean {
    return this.masters.has(hash);
  }

  registerMaster(hash: string, frame: FrameNode, sheetXOffset: number): InstanceNode {
    const component = figma.createComponentFromNode(frame);
    component.name = `Component/${hash}`;
    this.ensureSheet(sheetXOffset).appendChild(component);
    this.masters.set(hash, component);
    return component.createInstance();
  }

  createInstance(hash: string): InstanceNode | null {
    const master = this.masters.get(hash);
    return master ? master.createInstance() : null;
  }
}
