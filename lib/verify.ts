import { randomBytes, randomInt } from "node:crypto";

type G = typeof globalThis & {
  __codes?: Map<string, { code: string; exp: number }>;
  __tokens?: Map<string, { email: string; exp: number }>;
};
const g = globalThis as G;
const codes = (g.__codes ??= new Map());
const tokens = (g.__tokens ??= new Map());

export function startVerification(email: string) {
  const code = String(randomInt(100000, 999999));
  codes.set(email.toLowerCase(), { code, exp: Date.now() + 10 * 60_000 });
  // No email provider is wired up yet. In demo mode the code is returned to the
  // client. Replace this with a real mail send (Resend, SES) before shipping.
  return code;
}

export function checkVerification(email: string, code: string): string | null {
  const key = email.toLowerCase();
  const rec = codes.get(key);
  if (!rec || rec.exp < Date.now() || rec.code !== code) return null;
  codes.delete(key);
  const token = randomBytes(24).toString("hex");
  tokens.set(token, { email: key, exp: Date.now() + 30 * 60_000 });
  return token;
}

export function emailForToken(token: string): string | null {
  const rec = tokens.get(token);
  if (!rec || rec.exp < Date.now()) return null;
  return rec.email;
}
