import dns from "node:dns/promises";
import net from "node:net";

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "169.254.169.254",
]);

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 0) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  return false;
}

export async function assertSafeUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error(`Blocked host: ${host}`);
  }

  if (net.isIP(host)) {
    if (net.isIPv4(host) && isPrivateIPv4(host)) {
      throw new Error(`Blocked private IP: ${host}`);
    }
    if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
      throw new Error(`Blocked private IPv6: ${host}`);
    }
    return parsed;
  }

  const records = await dns.lookup(host, { all: true });
  for (const rec of records) {
    if (rec.family === 4 && isPrivateIPv4(rec.address)) {
      throw new Error(`DNS resolved to private IP: ${rec.address}`);
    }
    if (
      rec.family === 6 &&
      (rec.address === "::1" || rec.address.startsWith("fc") || rec.address.startsWith("fd"))
    ) {
      throw new Error(`DNS resolved to private IPv6: ${rec.address}`);
    }
  }

  return parsed;
}
