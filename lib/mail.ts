// Sends the verification code with Resend when RESEND_API_KEY is set.
// Returns true if a real email was sent, false if we are in demo mode.
export async function sendCodeEmail(to: string, code: string): Promise<boolean> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: process.env.MAIL_FROM || "Digital Ghost <onboarding@resend.dev>",
      to,
      subject: "Your Digital Ghost verification code",
      text: `Your code is ${code}. It expires in 10 minutes. If you did not request it, ignore this email.`,
    }),
  });
  if (!r.ok) throw new Error(`Email send failed (${r.status})`);
  return true;
}

type G = typeof globalThis & { __hits?: Map<string, number[]> };
const hits: Map<string, number[]> = ((globalThis as G).__hits ??= new Map<string, number[]>());

// Simple in-memory limiter: max `limit` calls per `windowMs` per key.
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  return true;
}
