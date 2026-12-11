export interface IRColor {
  r: number; // 0..1
  g: number; // 0..1
  b: number; // 0..1
  a: number; // 0..1
}

export interface IRGradientStop {
  position: number; // 0..1
  color: IRColor;
}

export type IRPaint =
  | {
      type: "SOLID";
      color: IRColor;
      opacity?: number;
      visible?: boolean;
    }
  | {
      type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL";
      stops: IRGradientStop[];
      angleDeg?: number;
      opacity?: number;
      visible?: boolean;
    }
  | {
      type: "IMAGE";
      assetHash: string;
      scaleMode: "FILL" | "FIT" | "CROP" | "TILE";
      opacity?: number;
      visible?: boolean;
    };

export interface IRStroke {
  color: IRColor;
  weight: number;
  align: "INSIDE" | "CENTER" | "OUTSIDE";
  dashPattern?: number[];
  sides?: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

export type IREffect =
  | {
      type: "DROP_SHADOW" | "INNER_SHADOW";
      color: IRColor;
      offset: { x: number; y: number };
      radius: number;
      spread: number;
      visible?: boolean;
    }
  | {
      type: "LAYER_BLUR" | "BACKGROUND_BLUR";
      radius: number;
      visible?: boolean;
    };

export interface IRBoxSides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface IRBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface IRAutoLayout {
  mode: "HORIZONTAL" | "VERTICAL" | "GRID";
  wrap: "NO_WRAP" | "WRAP";
  itemSpacing: number;
  counterAxisSpacing?: number;
  padding: IRBoxSides;
  primaryAxisAlign: "MIN" | "CENTER" | "MAX" | "SPACE_BETWEEN";
  counterAxisAlign: "MIN" | "CENTER" | "MAX" | "BASELINE";
}

export interface IRRawCssLayout {
  display: string;
  flexDirection?: string;
  flexWrap?: string;
  justifyContent?: string;
  alignItems?: string;
  alignSelf?: string;
  flexGrow?: number;
  flexShrink?: number;
  gap?: { row: number; column: number };
  padding: IRBoxSides;
  margin: IRBoxSides;
  overflowX: string;
  overflowY: string;
  transform?: string;
}

export interface IRBaseNode {
  id: string;
  name: string;
  tag: string;
  bounds: IRBounds;
  opacity: number;
  visible: boolean;
  blendMode: string;
  zIndex: number | "auto";
  positionType: "static" | "relative" | "absolute" | "fixed" | "sticky";
  layoutPositioning: "AUTO" | "ABSOLUTE";
  sizing: {
    horizontal: "FIXED" | "HUG" | "FILL";
    vertical: "FIXED" | "HUG" | "FILL";
    minWidth?: number;
    maxWidth?: number;
    minHeight?: number;
    maxHeight?: number;
  };
  rawCss: IRRawCssLayout;
}

export interface IRFrameNode extends IRBaseNode {
  type: "FRAME";
  clipsContent: boolean;
  fills: IRPaint[];
  strokes: IRStroke[];
  cornerRadius: [number, number, number, number];
  effects: IREffect[];
  autoLayout: IRAutoLayout | null;
  children: IRNode[];
  componentHash?: string;
}

export interface IRTextRun {
  start: number;
  end: number;
  fontFamily: string;
  fontWeight: number;
  fontStyle: "normal" | "italic";
  fontSize: number;
  lineHeightPx: number | null;
  letterSpacingPx: number;
  color: IRColor;
  decoration: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  textCase?: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";
}

export interface IRTextNode extends IRBaseNode {
  type: "TEXT";
  characters: string;
  textAlignHorizontal: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  runs: IRTextRun[];
}

export interface IRVectorNode extends IRBaseNode {
  type: "VECTOR";
  svgMarkup: string;
}

export interface IRImageNode extends IRBaseNode {
  type: "IMAGE";
  assetHash: string;
  scaleMode: "FILL" | "FIT" | "CROP" | "TILE";
  cornerRadius: [number, number, number, number];
}

export type IRNode = IRFrameNode | IRTextNode | IRVectorNode | IRImageNode;

export interface IRAsset {
  hash: string;
  mimeType: string;
  width: number;
  height: number;
  dataBase64?: string;
  url?: string;
}

export interface IRDesignTokens {
  colors: Record<string, IRColor>;
  spacing: Record<string, number>;
  radii: Record<string, number>;
  typography: Record<
    string,
    {
      fontFamily: string;
      fontWeight: number;
      fontSize: number;
      lineHeightPx: number | null;
    }
  >;
}

export interface IRDocument {
  version: "1.0";
  meta: {
    url?: string;
    title: string;
    viewport: { width: number; height: number; deviceScaleFactor: number };
    theme: "light" | "dark";
    direction: "ltr" | "rtl";
    capturedAt: string;
  };
  root: IRFrameNode;
  assets: Record<string, IRAsset>;
  tokens: IRDesignTokens;
}
