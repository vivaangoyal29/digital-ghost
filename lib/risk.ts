import type { Action, Finding, Severity } from "./types";

const WEIGHT: Record<Severity, number> = { low: 2, medium: 6, high: 12, critical: 20 };

export function scoreFindings(findings: Finding[]): { score: number; grade: string } {
  const raw = findings.reduce((n, f) => n + WEIGHT[f.severity], 0);
  const score = Math.min(100, raw);
  const grade = score >= 75 ? "Severe" : score >= 50 ? "High" : score >= 25 ? "Moderate" : "Low";
  return { score, grade };
}

export function buildActions(findings: Finding[]): Action[] {
  const actions: Action[] = [];
  const breaches = findings.filter((f) => f.source === "breach");
  const pw = breaches.filter((b) => b.dataTypes?.includes("Passwords"));
  if (pw.length) {
    actions.push({
      id: "pw",
      title: "Change passwords and turn on a password manager",
      why: `Your password was exposed in ${pw.length} breach${pw.length > 1 ? "es" : ""} (${pw.map((p) => p.title.replace(" data breach", "")).join(", ")}). Reused passwords can unlock other accounts.`,
      severity: "critical",
      link: "https://bitwarden.com/",
    });
    actions.push({
      id: "2fa",
      title: "Enable two-factor authentication on email and banking",
      why: "2FA stops attackers who already have your leaked password.",
      severity: "high",
      link: "https://2fa.directory/",
    });
  }
  if (breaches.some((b) => b.dataTypes?.includes("Phone numbers"))) {
    actions.push({
      id: "phone",
      title: "Watch for SIM-swap and phishing texts",
      why: "Your phone number was leaked. Set a SIM PIN with your carrier.",
      severity: "high",
    });
  }
  for (const b of findings.filter((f) => f.source === "broker")) {
    actions.push({
      id: b.id,
      title: `Opt out of ${b.title.split(" may")[0]}`,
      why: "Removes your listing from a people-search site.",
      severity: "medium",
      link: b.url,
    });
  }
  const profiles = findings.filter((f) => f.source === "username");
  if (profiles.length) {
    actions.push({
      id: "profiles",
      title: `Review or delete ${profiles.length} old public profile${profiles.length > 1 ? "s" : ""}`,
      why: "Reusing one username makes you easy to link across the web.",
      severity: "low",
      link: profiles[0].url,
    });
  }
  for (const w of findings.filter((f) => f.source === "web" && f.severity !== "low")) {
    actions.push({
      id: w.id,
      title: `Ask for removal: ${w.title}`,
      why: w.detail,
      severity: w.severity,
      link: w.url,
    });
  }
  const order: Severity[] = ["critical", "high", "medium", "low"];
  return actions.sort((a, b) => order.indexOf(a.severity) - order.indexOf(b.severity));
}
