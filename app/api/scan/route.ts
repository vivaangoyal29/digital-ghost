import { runScan } from "@/lib/agent";
import { rateLimit } from "@/lib/mail";
import { emailForToken } from "@/lib/verify";
import type { ScanEvent } from "@/lib/types";

export const maxDuration = 120;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = emailForToken(String(body.token ?? ""));
  if (!email) return new Response("Verify your email first.", { status: 401 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!rateLimit(`scan:${email}`, 5, 60 * 60_000) || !rateLimit(`scan-ip:${ip}`, 15, 60 * 60_000)) {
    return new Response("Scan limit reached. Try again later.", { status: 429 });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : undefined;
  const username = typeof body.username === "string" ? body.username.trim().slice(0, 32) : undefined;

  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: ScanEvent) => controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      try {
        await runScan({ email, name: name || undefined, username: username || undefined }, emit);
      } catch (e) {
        emit({ type: "error", message: (e as Error).message });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/x-ndjson", "cache-control": "no-store" } });
}
