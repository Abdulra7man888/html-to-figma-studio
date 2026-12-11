import path from "node:path";
import { fileURLToPath } from "node:url";
import esbuild from "esbuild";
import { chromium, type Browser } from "playwright";
import type { IRDocument } from "@h2f/ir-schema";
import { optimizeDocument } from "@h2f/layout-optimizer";
import { assertSafeUrl } from "./ssrf.js";

export interface CaptureOptions {
  url: string;
  viewports?: Array<{ width: number; height: number }>;
  themes?: Array<"light" | "dark">;
  stripCookieBanners?: boolean;
  includeScreenshot?: boolean;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface CaptureVariantResult {
  viewport: { width: number; height: number };
  theme: "light" | "dark";
  document: IRDocument;
  screenshotBase64?: string;
}

let cachedExtractorScript: string | null = null;

async function getExtractorScript(): Promise<string> {
  if (cachedExtractorScript) return cachedExtractorScript;
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const entry = path.resolve(__dirname, "../../../packages/dom-extractor/src/index.ts");
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "__H2F_EXTRACTOR__",
    target: "es2020",
  });
  cachedExtractorScript = result.outputFiles[0].text;
  return cachedExtractorScript;
}

const COOKIE_BANNER_SELECTORS = [
  "#onetrust-banner-sdk",
  ".cookie-banner",
  "[id*='cookie-consent']",
  "[class*='cookie-consent']",
  "[aria-label*='cookie' i]",
];

async function hydrateAssetsBase64(doc: IRDocument): Promise<void> {
  await Promise.all(
    Object.values(doc.assets).map(async (asset) => {
      if (!asset.url || asset.dataBase64) return;
      try {
        await assertSafeUrl(asset.url);
        const res = await fetch(asset.url);
        if (!res.ok) return;
        const buf = Buffer.from(await res.arrayBuffer());
        asset.dataBase64 = buf.toString("base64");
        asset.mimeType = res.headers.get("content-type") ?? asset.mimeType;
      } catch {
        // Skip unreachable or blocked assets
      }
    })
  );
}

export class RenderWorker {
  private browser: Browser | null = null;

  async init(): Promise<void> {
    if (!this.browser) {
      this.browser = await chromium.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
      });
    }
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async captureUrl(options: CaptureOptions): Promise<CaptureVariantResult[]> {
    const safeUrl = await assertSafeUrl(options.url);
    await this.init();
    if (!this.browser) throw new Error("Browser failed to initialize.");

    const extractorScript = await getExtractorScript();
    const viewports = options.viewports ?? [{ width: 1440, height: 900 }];
    const themes = options.themes ?? ["light"];
    const timeoutMs = options.timeoutMs ?? 30_000;
    const results: CaptureVariantResult[] = [];

    for (const theme of themes) {
      for (const viewport of viewports) {
        const context = await this.browser.newContext({
          viewport,
          colorScheme: theme,
          extraHTTPHeaders: options.headers,
        });

        try {
          const page = await context.newPage();
          await page.goto(safeUrl.toString(), {
            waitUntil: "networkidle",
            timeout: timeoutMs,
          });

          await page.evaluate(async () => {
            if (document.fonts?.ready) {
              await document.fonts.ready;
            }
          });

          if (options.stripCookieBanners !== false) {
            await page.evaluate((selectors: string[]) => {
              for (const sel of selectors) {
                document.querySelectorAll(sel).forEach((el) => el.remove());
              }
            }, COOKIE_BANNER_SELECTORS);
          }

          await page.addScriptTag({ content: extractorScript });
          const rawDoc = await page.evaluate(() => {
            const api = (window as unknown as { __H2F_EXTRACTOR__: { extractDocument: () => IRDocument } })
              .__H2F_EXTRACTOR__;
            return api.extractDocument();
          });

          const optimized = optimizeDocument(rawDoc);
          await hydrateAssetsBase64(optimized);

          let screenshotBase64: string | undefined;
          if (options.includeScreenshot) {
            const png = await page.screenshot({ fullPage: true, type: "png" });
            screenshotBase64 = png.toString("base64");
          }

          results.push({
            viewport,
            theme,
            document: optimized,
            screenshotBase64,
          });
        } finally {
          await context.close();
        }
      }
    }

    return results;
  }
}
