import { NextResponse } from "next/server";
import { rateLimit, sendCodeEmail } from "@/lib/mail";
import { checkVerification, startVerification } from "@/lib/verify";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = String(body.email ?? "").trim();
  if (!EMAIL.test(email)) return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!rateLimit(`verify:${ip}`, 12, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many attempts. Try again in a few minutes." }, { status: 429 });
  }

  if (body.code) {
    const token = checkVerification(email, String(body.code));
    if (!token) return NextResponse.json({ error: "Wrong or expired code." }, { status: 401 });
    return NextResponse.json({ token });
  }

  const code = startVerification(email);
  try {
    const emailed = await sendCodeEmail(email, code);
    // Only reveal the code on screen when no email provider is configured (demo mode).
    return NextResponse.json({ sent: true, ...(emailed ? {} : { demoCode: code }) });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
