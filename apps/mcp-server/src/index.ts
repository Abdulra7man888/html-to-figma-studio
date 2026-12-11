#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { RenderWorker } from "@h2f/render-worker";
import { exportDocumentToHtml } from "@h2f/figma-builder/dist/export-html.js";
import type { IRDocument } from "@h2f/ir-schema";

const server = new McpServer({
  name: "html-to-figma-studio",
  version: "0.1.0",
});

const worker = new RenderWorker();

server.tool(
  "capture_url_to_figma_ir",
  "Render a public URL in headless Chromium and return an optimized Figma IRDocument JSON payload.",
  {
    url: z.string().url(),
    viewportWidth: z.number().int().min(320).max(3840).default(1440),
    theme: z.enum(["light", "dark"]).default("light"),
    includeScreenshot: z.boolean().default(false),
  },
  async ({ url, viewportWidth, theme, includeScreenshot }) => {
    const variants = await worker.captureUrl({
      url,
      viewports: [{ width: viewportWidth, height: 900 }],
      themes: [theme],
      includeScreenshot,
    });

    const first = variants[0];
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(first.document, null, 2),
        },
      ],
    };
  }
);

server.tool(
  "export_ir_to_html",
  "Convert a Figma IRDocument JSON back into clean semantic HTML + Tailwind CSS.",
  {
    irJson: z.string(),
  },
  async ({ irJson }) => {
    const doc = JSON.parse(irJson) as IRDocument;
    const html = exportDocumentToHtml(doc);
    return {
      content: [
        {
          type: "text",
          text: html,
        },
      ],
    };
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
