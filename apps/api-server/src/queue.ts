import crypto from "node:crypto";
import type { CaptureOptions, CaptureVariantResult, RenderWorker } from "@h2f/render-worker";

export type JobStatus = "queued" | "running" | "completed" | "failed";

export interface BulkCaptureJob {
  id: string;
  status: JobStatus;
  createdAt: string;
  completedAt?: string;
  urls: string[];
  results: Record<string, CaptureVariantResult[]>;
  errors: Record<string, string>;
}

export class CaptureJobQueue {
  private readonly jobs = new Map<string, BulkCaptureJob>();
  private readonly pending: Array<{ jobId: string; options: Omit<CaptureOptions, "url"> }> = [];
  private activeCount = 0;

  constructor(
    private readonly worker: RenderWorker,
    private readonly concurrency = 2
  ) {}

  enqueue(urls: string[], options: Omit<CaptureOptions, "url">): BulkCaptureJob {
    const job: BulkCaptureJob = {
      id: crypto.randomUUID(),
      status: "queued",
      createdAt: new Date().toISOString(),
      urls,
      results: {},
      errors: {},
    };
    this.jobs.set(job.id, job);
    this.pending.push({ jobId: job.id, options });
    this.drain();
    return job;
  }

  get(jobId: string): BulkCaptureJob | undefined {
    return this.jobs.get(jobId);
  }

  private drain(): void {
    while (this.activeCount < this.concurrency && this.pending.length > 0) {
      const next = this.pending.shift();
      if (!next) break;
      this.activeCount += 1;
      void this.runJob(next.jobId, next.options).finally(() => {
        this.activeCount -= 1;
        this.drain();
      });
    }
  }

  private async runJob(jobId: string, options: Omit<CaptureOptions, "url">): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;
    job.status = "running";

    for (const url of job.urls) {
      try {
        job.results[url] = await this.worker.captureUrl({ ...options, url });
      } catch (err) {
        job.errors[url] = err instanceof Error ? err.message : String(err);
      }
    }

    job.status = Object.keys(job.results).length > 0 ? "completed" : "failed";
    job.completedAt = new Date().toISOString();
  }
}
