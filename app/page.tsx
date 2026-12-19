"use client";

import { useState } from "react";
import type { Action, Finding, ScanEvent } from "@/lib/types";

type Step = "email" | "code" | "details" | "scanning" | "done";

const SEV: Record<string, string> = {
  critical: "text-red-400 border-red-500/40",
  high: "text-orange-400 border-orange-500/40",
  medium: "text-yellow-300 border-yellow-500/40",
  low: "text-sky-300 border-sky-500/40",
};

function Ghost({ clarity }: { clarity: number }) {
  return (
    <div
      className="select-none text-center transition-all duration-700"
      style={{ opacity: 0.15 + clarity * 0.85, filter: `blur(${(1 - clarity) * 8}px)` }}
    >
      <div className="text-8xl">👻</div>
    </div>
  );
}

export default function Home() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [token, setToken] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [summary, setSummary] = useState("");
  const [result, setResult] = useState<{ score: number; grade: string; actions: Action[] } | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  async function post(url: string, body: object) {
    return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  }

  async function sendCode() {
    setError("");
    const r = await post("/api/verify", { email });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    setDemoCode(j.demoCode ?? "");
    setStep("code");
  }

  async function confirmCode() {
    setError("");
    const r = await post("/api/verify", { email, code });
    const j = await r.json();
    if (!r.ok) return setError(j.error);
    setToken(j.token);
    setStep("details");
  }

  async function scan() {
    setError("");
    setLog([]);
    setFindings([]);
    setResult(null);
    setSummary("");
    setStep("scanning");
    const r = await post("/api/scan", { token, name, username });
    if (!r.ok || !r.body) {
      setError(await r.text());
      return setStep("details");
    }
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const e: ScanEvent = JSON.parse(line);
        if (e.type === "status") setLog((l) => [...l, e.message]);
        if (e.type === "thought") setLog((l) => [...l, `💭 ${e.message}`]);
        if (e.type === "tool") setLog((l) => [...l, `🔎 ${e.name}(${Object.values((e.input ?? {}) as object).join(", ")})`]);
        if (e.type === "finding") setFindings((f) => [...f, e.finding]);
        if (e.type === "summary") setSummary(e.text);
        if (e.type === "error") setLog((l) => [...l, `⚠️ ${e.message}`]);
        if (e.type === "result") {
          setResult({ score: e.score, grade: e.grade, actions: e.actions });
          setStep("done");
        }
      }
    }
  }

  const clarity = step === "done" || step === "scanning" ? Math.min(1, findings.length / 12) : 0.1;
  const input = "w-full rounded-lg bg-white/5 border border-white/10 px-4 py-3 outline-none focus:border-violet-400";
  const btn = "rounded-lg bg-violet-500 hover:bg-violet-400 px-5 py-3 font-medium disabled:opacity-40";

  return (
    <main className="min-h-screen bg-[#0b0b14] text-zinc-100 px-6 py-12">
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-3 text-center">
          <Ghost clarity={clarity} />
          <h1 className="text-4xl font-bold tracking-tight">Digital Ghost</h1>
          <p className="text-zinc-400">See what the internet knows about you, and what to do about it.</p>
        </header>

        {step === "email" && (
          <section className="space-y-3">
            <p className="text-sm text-zinc-400">You can only scan an email you own. We verify it first and store nothing after your session.</p>
            <input className={input} placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button className={btn} onClick={sendCode} disabled={!email}>Send verification code</button>
          </section>
        )}

        {step === "code" && (
          <section className="space-y-3">
            {demoCode && (
              <p className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-3 text-sm text-yellow-200">
                Demo mode: no email provider is connected, so your code is <b>{demoCode}</b>.
              </p>
            )}
            <input className={input} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className={btn} onClick={confirmCode} disabled={code.length < 6}>Verify</button>
          </section>
        )}

        {step === "details" && (
          <section className="space-y-3">
            <p className="text-sm text-zinc-400">Optional details help the agent dig deeper.</p>
            <input className={input} placeholder="Full name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            <input className={input} placeholder="Username you reuse (optional)" value={username} onChange={(e) => setUsername(e.target.value)} />
            <button className={btn} onClick={scan}>Summon the ghost</button>
          </section>
        )}

        {error && <p className="text-red-400 text-sm">{error}</p>}

        {(step === "scanning" || step === "done") && (
          <>
            <section className="rounded-xl border border-white/10 bg-white/[0.03] p-4 font-mono text-sm space-y-1">
              {log.map((l, i) => <div key={i} className="text-zinc-300">{l}</div>)}
              {step === "scanning" && <div className="animate-pulse text-violet-300">Investigating…</div>}
            </section>

            {result && (
              <section className="rounded-xl border border-white/10 p-6 text-center space-y-2">
                <div className="text-6xl font-bold">{result.score}<span className="text-2xl text-zinc-500">/100</span></div>
                <div className="text-lg">Exposure: <b>{result.grade}</b></div>
                {summary && <p className="text-zinc-300 pt-2">{summary}</p>}
              </section>
            )}

            <section className="space-y-2">
              {findings.map((f) => (
                <a key={f.id} href={f.url} target="_blank" rel="noreferrer" className={`block rounded-lg border bg-white/[0.03] p-3 ${SEV[f.severity]}`}>
                  <div className="flex justify-between gap-3">
                    <span className="font-medium">{f.title}</span>
                    <span className="text-xs uppercase">{f.severity}</span>
                  </div>
                  <div className="text-sm text-zinc-400">{f.detail}</div>
                </a>
              ))}
            </section>

            {result && (
              <section className="space-y-2">
                <h2 className="text-xl font-semibold">Your action plan</h2>
                {result.actions.map((a) => (
                  <label key={a.id} className="flex gap-3 rounded-lg border border-white/10 p-3 cursor-pointer">
                    <input type="checkbox" checked={!!checked[a.id]} onChange={() => setChecked((c) => ({ ...c, [a.id]: !c[a.id] }))} />
                    <div className={checked[a.id] ? "opacity-40 line-through" : ""}>
                      <div className="font-medium">
                        {a.title}{" "}
                        {a.link && <a href={a.link} target="_blank" rel="noreferrer" className="text-violet-300 text-sm">open ↗</a>}
                      </div>
                      <div className="text-sm text-zinc-400">{a.why}</div>
                    </div>
                  </label>
                ))}
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
