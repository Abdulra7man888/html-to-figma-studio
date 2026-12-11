# HTML-to-Figma Studio

A production-ready, modular monorepo that converts any HTML & CSS, live website, or authenticated browser state into fully editable Figma designs with Auto Layout, Variables, Text Styles, and reusable Components.

## Monorepo Architecture

- `packages/ir-schema` — Shared TypeScript Intermediate Representation (IR) types.
- `packages/dom-extractor` — Zero-dependency browser DOM/Shadow DOM walker and CSS style parser.
- `packages/layout-optimizer` — 5-pass bottom-up optimizer (paint-order sorting, wrapper pruning, Flexbox/Grid/Block Auto Layout inference, RTL support, and token/component clustering).
- `packages/figma-builder` — Figma Plugin API builder (Frames, Auto Layout, mixed text runs, SVG vectors, image fills, Variables, Text Styles, Master Components) + bi-directional IR-to-HTML/Tailwind exporter.
- `apps/figma-plugin` — Local-first Figma Desktop plugin with HTML/CSS paste, `.html` file upload, and live sandboxed rendering.
- `apps/chrome-extension` — Manifest V3 Chromium extension for authenticated pages and interactive element picking.
- `apps/render-worker` — Playwright headless Chromium capture engine with SSRF protection, multi-viewport/theme capture, cookie-banner stripping, and reference screenshots.
- `apps/api-server` — Fastify REST API with bulk URL job queue and SSRF-safe CORS image proxy.
- `apps/mcp-server` — Model Context Protocol (MCP) server for Claude, Cursor, and AI coding agents.

## Quick Start

```bash
pnpm install
pnpm build
```

### 1. Load the Figma Plugin
1. Open **Figma Desktop** and any design file.
2. Go to **Plugins -> Development -> Import plugin from manifest...**
3. Select `apps/figma-plugin/manifest.json`.

### 2. Load the Chrome Extension
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/chrome-extension/dist`.

### 3. Run the Cloud API & Render Worker (Docker)
```bash
docker compose up --build
```
The API listens on `http://localhost:8787` (`/health`, `POST /v1/capture`, `POST /v1/jobs`, `GET /v1/jobs/:id`, `GET /v1/proxy-asset`).

### 4. Connect the MCP Server
```bash
node apps/mcp-server/dist/index.js
```
Expose `capture_url_to_figma_ir` and `export_ir_to_html` directly to Claude Desktop or Cursor.
