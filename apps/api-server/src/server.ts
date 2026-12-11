import Fastify from "fastify";
import cors from "@fastify/cors";
import { RenderWorker, assertSafeUrl, type CaptureOptions } from "@h2f/render-worker";
import { CaptureJobQueue } from "./queue.js";

const app = Fastify({ logger: true, bodyLimit: 20 * 1024 * 1024 });
await app.register(cors, { origin: true });

const worker = new RenderWorker();
const queue = new CaptureJobQueue(worker, Number(process.env.WORKER_CONCURRENCY ?? 2));

app.get("/health", async () => ({ status: "ok", service: "html-to-figma-api" }));

app.post<{ Body: CaptureOptions }>("/v1/capture", async (request, reply) => {
  const { url } = request.body ?? {};
  if (!url || typeof url !== "string") {
    return reply.code(400).send({ error: "Missing required field: url" });
  }
  try {
    const variants = await worker.captureUrl(request.body);
    return { variants };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return reply.code(422).send({ error: message });
  }
});

app.post<{ Body: { urls: string[]; options?: Omit<CaptureOptions, "url"> } }>(
  "/v1/jobs",
  async (request, reply) => {
    const { urls, options = {} } = request.body ?? {};
    if (!Array.isArray(urls) || urls.length === 0) {
      return reply.code(400).send({ error: "urls must be a non-empty array" });
    }
    const job = queue.enqueue(urls, options);
    return reply.code(202).send({ jobId: job.id, status: job.status });
  }
);

app.get<{ Params: { id: string } }>("/v1/jobs/:id", async (request, reply) => {
  const job = queue.get(request.params.id);
  if (!job) {
    return reply.code(404).send({ error: "Job not found" });
  }
  return job;
});

app.get<{ Querystring: { url?: string } }>("/v1/proxy-asset", async (request, reply) => {
  const rawUrl = request.query.url;
  if (!rawUrl) {
    return reply.code(400).send({ error: "Missing url query parameter" });
  }
  try {
    const safeUrl = await assertSafeUrl(rawUrl);
    const res = await fetch(safeUrl.toString());
    if (!res.ok) {
      return reply.code(res.status).send({ error: "Upstream asset fetch failed" });
    }
    const contentType = res.headers.get("content-type") ?? "application/octet-stream";
    const buf = Buffer.from(await res.arrayBuffer());
    return reply.header("content-type", contentType).send(buf);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return reply.code(400).send({ error: message });
  }
});

const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "0.0.0.0";

const shutdown = async () => {
  await worker.close();
  await app.close();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

await app.listen({ port, host });
