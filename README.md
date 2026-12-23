# HTML-to-Figma Studio

A modular TypeScript monorepo that converts **HTML & CSS snippets, live URLs, and authenticated browser states** into clean, editable Figma designs with native **Auto Layout, Variables, Text Styles, SVG vectors, and reusable Components** — plus a bi-directional **IR-to-HTML/Tailwind exporter** and an **MCP server** for AI coding agents.

![Status](https://img.shields.io/badge/status-Active%20Beta%20(~75%25)-F59E0B)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6)
![Monorepo](https://img.shields.io/badge/monorepo-Turborepo%20%2B%20pnpm-EF4444)
![Runtime](https://img.shields.io/badge/capture-Playwright%201.50%20%2B%20Fastify%205-0D9488)
![MCP](https://img.shields.io/badge/AI%20Agents-MCP%20Server-6366F1)

> **Project Status — Active Beta (~75% Complete):** The end-to-end conversion pipeline (DOM/Shadow DOM extraction, 5-pass Auto Layout optimization, Figma Plugin builder, Chrome Extension, SSRF-safe Playwright render worker, Fastify API, MCP server, and Docker image) is implemented and functional. Remaining work focuses on expanding automated test coverage across all packages, adding GitHub Actions CI, and polishing complex CSS Grid/animation edge cases.

---

## 1. Project Overview & Problem Statement

Hand-translating live web pages, design prototypes, or component libraries into Figma typically produces flat, unmaintainable frames with broken Flexbox spacing, missing borders, or ungrouped layers.

**HTML-to-Figma Studio** solves this with a compiler-inspired architecture that decouples **DOM extraction**, **layout optimization**, and **Figma synthesis** via a shared Intermediate Representation (IR):

- **Works Everywhere:** Supports pasting raw HTML/CSS snippets directly in Figma Desktop, capturing authenticated pages via a Manifest V3 Chrome Extension, rendering live public URLs via headless Chromium, or invoking captures programmatically from AI coding agents via MCP.
- **5-Pass Bottom-Up Layout Optimizer:** Converts raw computed CSS styles into idiomatic Figma Auto Layout (`HORIZONTAL` / `VERTICAL`, `FILL` / `HUG` flex-grow rules, `SPACE_BETWEEN`, individual border-side stroke weights, RTL support, wrapper pruning, and repeated-element clustering).
- **Security by Design:** Built-in SSRF validation on the Playwright render worker and CORS asset proxy to block internal/private network access during URL capture.

---

## 2. Implementation Status Matrix

| Component / Capability | Status | Notes |
| --- | --- | --- |
| **Shared IR Schema** (`packages/ir-schema`) | Implemented | Versioned TypeScript IR contract shared across all apps and packages |
| **Zero-Dep DOM Extractor** (`packages/dom-extractor`) | Implemented | Walks DOM & Shadow DOM, resolves computed CSS styles, borders, typography, and SVG |
| **5-Pass Layout Optimizer** (`packages/layout-optimizer`) | Implemented | Paint-order sorting, wrapper pruning, Flexbox/Grid/Block Auto Layout, RTL, token clustering + unit tests |
| **Figma Builder & Exporter** (`packages/figma-builder`) | Implemented | Auto Layout frames, mixed text runs, individual side strokes, SVG vectors, Variables, Text Styles, Components + IR-to-HTML/Tailwind export |
| **Figma Desktop Plugin** (`apps/figma-plugin`) | Implemented | Local-first plugin with HTML/CSS paste, `.html` file upload, standards-mode wrapper, and live canvas rendering |
| **Chrome Extension** (`apps/chrome-extension`) | Implemented | Manifest V3 extension for capturing authenticated pages & interactive element selection |
| **Playwright Render Worker** (`apps/render-worker`) | Implemented | Headless Chromium capture with SSRF protection, multi-viewport/theme capture & cookie-banner stripping |
| **Fastify Cloud API** (`apps/api-server`) | Implemented | Bulk URL job queue (`/v1/capture`, `/v1/jobs`, `/v1/jobs/:id`) & SSRF-safe CORS image proxy |
| **MCP Server** (`apps/mcp-server`) | Implemented | Exposes `capture_url_to_figma_ir` and `export_ir_to_html` for Claude Desktop, Cursor, and AI agents |
| **Expanded Test Suite & GitHub CI** | In Progress | Core optimizer tests exist (`optimizer.test.ts`); adding package-wide Vitest suites, visual regression fixtures, and GitHub Actions CI |
| **Advanced CSS Grid & Animations** | Planned | Deeper subgrid/complex keyframe fidelity and Figma variable-mode auto-binding |

---

## 3. Architecture

```mermaid
flowchart LR
    Inputs["Raw HTML/CSS · Live URL\nChrome Extension (Auth)\nAI Agent (MCP)"] --> Capture["Capture Layer\ndom-extractor / render-worker\n(Playwright + SSRF Guard)"]
    Capture --> IR1["Raw DOM IR\n(packages/ir-schema)"]
    IR1 --> Opt["5-Pass Layout Optimizer\nSort · Prune · Auto Layout\nRTL · Token/Component Cluster"]
    Opt --> IR2["Optimized IR"]
    IR2 --> Builder["Figma Builder\n(packages/figma-builder)"]
    Builder --> Figma["Figma Desktop Canvas\nAuto Layout · Variables · Components"]
    IR2 --> Export["Bi-Directional Exporter\nHTML + Tailwind CSS"]
```

---

## 4. Tech Stack & Versions

| Layer | Technology | Version | Purpose |
| --- | --- | --- | --- |
| **Language** | TypeScript | `5.7` | Strict shared types across 4 packages and 5 applications |
| **Monorepo** | Turborepo + pnpm Workspaces | `2.3` / `9.15` | Cached incremental builds, typechecking, and test orchestration |
| **Browser Capture** | Playwright (Chromium) + esbuild | `1.50` / `0.24` | Headless rendering, multi-viewport capture, bundled zero-dep DOM walker |
| **API Server** | Fastify + `@fastify/cors` | `5.2` / `10.0` | Async capture job queue and SSRF-safe asset proxy (`:8787`) |
| **AI Integration** | `@modelcontextprotocol/sdk` + Zod | `1.12` / `3.24` | MCP stdio server exposing URL-to-IR capture and IR-to-HTML tools |
| **Container Runtime** | Docker (`playwright:v1.50.0-noble`) | — | Self-contained headless Chromium + Fastify API deployment |

---

## 5. Prerequisites & Installation

- **Node.js** (`20+` LTS) & **pnpm** (`9.15+`)
- **Docker Desktop** (optional — for containerized API + Playwright worker)
- **Figma Desktop** (for loading `apps/figma-plugin`)

### Step 1: Clone & Build the Monorepo
```bash
git clone https://github.com/Abdulra7man888/html-to-figma-studio.git
cd html-to-figma-studio
pnpm install
pnpm build
```

### Step 2: Load the Figma Desktop Plugin
1. Open **Figma Desktop** and open any design file.
2. Navigate to **Plugins → Development → Import plugin from manifest...**
3. Select `apps/figma-plugin/manifest.json`.
4. Paste an HTML/CSS snippet, upload an `.html` file, or import captured JSON IR to build editable Figma layers.

### Step 3: Load the Chrome Extension (Authenticated Pages)
1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `apps/chrome-extension/dist`.

### Step 4: Run the Cloud API & Playwright Render Worker (Docker)
```bash
docker compose up --build
```
The API listens on `http://localhost:8787`:
- `GET /health` — Service liveness probe
- `POST /v1/capture` — Synchronous single-URL capture to IR
- `POST /v1/jobs` & `GET /v1/jobs/:id` — Bulk async URL capture queue
- `GET /v1/proxy-asset` — SSRF-validated CORS asset proxy for Figma image fills

### Step 5: Connect the MCP Server (AI Coding Agents)
```bash
node apps/mcp-server/dist/index.js
```
Exposes `capture_url_to_figma_ir` and `export_ir_to_html` directly to Claude Desktop, Cursor, or any MCP-compatible client.

---

## 6. Repository Structure

```text
├── apps/
│   ├── api-server/        # Fastify 5 REST API, bulk capture queue, SSRF-safe asset proxy
│   ├── chrome-extension/  # Manifest V3 extension for authenticated page & element capture
│   ├── figma-plugin/      # Local-first Figma Desktop plugin UI & sandboxed renderer
│   ├── mcp-server/        # Model Context Protocol server for AI coding agents
│   └── render-worker/     # Playwright headless Chromium capture engine
├── packages/
│   ├── dom-extractor/     # Zero-dependency DOM/Shadow DOM walker & CSS parser
│   ├── figma-builder/     # Figma Plugin API builder + IR-to-HTML/Tailwind exporter
│   ├── ir-schema/         # Shared Intermediate Representation (IR) TypeScript schema
│   └── layout-optimizer/  # 5-pass bottom-up Auto Layout, RTL & component optimizer
├── Dockerfile             # Playwright Noble + pnpm monorepo image
└── docker-compose.yml     # Single-command API & worker deployment
```

---

## 7. Running Tests & Verification

```bash
pnpm typecheck   # Strict TypeScript check across all 9 workspace packages
pnpm test        # Runs layout optimizer unit tests via Turborepo
pnpm build       # Builds all packages, plugin bundle, extension, API, and MCP server
```
