import Anthropic from "@anthropic-ai/sdk";
import { buildActions, scoreFindings } from "./risk";
import { checkBreaches, checkDataBrokers, checkUsernames, searchWeb } from "./tools";
import type { Finding, Identity, ScanEvent } from "./types";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
const MAX_TURNS = 8;

const tools: Anthropic.Tool[] = [
  {
    name: "check_breaches",
    description: "Look up known data breaches that exposed the user's verified email address.",
    input_schema: { type: "object", properties: { email: { type: "string" } }, required: ["email"] },
  },
  {
    name: "check_usernames",
    description: "Check which popular sites have a public profile with this username.",
    input_schema: { type: "object", properties: { username: { type: "string" } }, required: ["username"] },
  },
  {
    name: "search_web",
    description: "Search the public web for pages that mention the user (name, email or username).",
    input_schema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    name: "check_data_brokers",
    description: "List people-search / data broker sites that commonly list a person by name.",
    input_schema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
];

const SYSTEM = `You are Ghost, a privacy agent. The user has verified they own the identity below and asked what the internet knows about them. You only investigate that identity.
Use the tools to build a picture: start with breaches, then follow leads (a username found in a breach or the email local part can be checked across sites; search the web for the email and name; check data brokers if you have a name).
Do not guess at other people. When finished, reply with a short plain-English summary (under 120 words) of the biggest exposure and what matters most. No markdown headings.`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runTool(name: string, input: Record<string, string>): Promise<Finding[]> {
  switch (name) {
    case "check_breaches":
      return checkBreaches(input.email);
    case "check_usernames":
      return checkUsernames(input.username);
    case "search_web":
      return searchWeb(input.query);
    case "check_data_brokers":
      return checkDataBrokers(input.name);
    default:
      return [];
  }
}

export async function runScan(id: Identity, emit: (e: ScanEvent) => void) {
  const all: Finding[] = [];
  const seen = new Set<string>();
  const add = async (fs: Finding[]) => {
    for (const f of fs) {
      if (seen.has(f.id)) continue;
      seen.add(f.id);
      all.push(f);
      emit({ type: "finding", finding: f });
      await sleep(250);
    }
  };
  const finish = (text: string) => {
    emit({ type: "summary", text });
    const { score, grade } = scoreFindings(all);
    emit({ type: "result", score, grade, actions: buildActions(all) });
  };

  const username = id.username || id.email.split("@")[0];

  // Scripted run when there is no Anthropic key, so the demo never fails.
  if (!process.env.ANTHROPIC_API_KEY) {
    emit({ type: "status", message: "Demo mode (no ANTHROPIC_API_KEY): running a scripted scan." });
    const steps: [string, Record<string, string>][] = [
      ["check_breaches", { email: id.email }],
      ["check_usernames", { username }],
      ["search_web", { query: `"${id.email}"` }],
      ["check_data_brokers", { name: id.name || username }],
    ];
    for (const [name, input] of steps) {
      emit({ type: "tool", name, input });
      await sleep(600);
      try {
        await add(await runTool(name, input));
      } catch (e) {
        emit({ type: "error", message: `${name} failed: ${(e as Error).message}` });
      }
    }
    finish("Your biggest exposure is leaked passwords from older breaches. Change any reused passwords first, then turn on two-factor authentication and request removal from people-search sites.");
    return;
  }

  const client = new Anthropic();
  const messages: Anthropic.MessageParam[] = [
    {
      role: "user",
      content: `Identity: email=${id.email}${id.name ? `, name=${id.name}` : ""}${id.username ? `, username=${id.username}` : ""}. Investigate.`,
    },
  ];

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 1500,
      system: SYSTEM,
      tools,
      messages,
    });
    messages.push({ role: "assistant", content: res.content });

    for (const block of res.content) {
      if (block.type === "text" && block.text.trim() && res.stop_reason === "tool_use") {
        emit({ type: "thought", message: block.text.trim() });
      }
    }

    if (res.stop_reason !== "tool_use") {
      const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("\n").trim();
      finish(text || "Scan complete.");
      return;
    }

    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const block of res.content) {
      if (block.type !== "tool_use") continue;
      emit({ type: "tool", name: block.name, input: block.input });
      try {
        const fs = await runTool(block.name, block.input as Record<string, string>);
        await add(fs);
        const brief = fs.map((f) => `${f.title} [${f.severity}] ${f.detail}`).join("\n").slice(0, 4000);
        results.push({ type: "tool_result", tool_use_id: block.id, content: brief || "No results." });
      } catch (e) {
        results.push({
          type: "tool_result",
          tool_use_id: block.id,
          content: `Error: ${(e as Error).message}`,
          is_error: true,
        });
      }
    }
    messages.push({ role: "user", content: results });
  }
  finish("Scan stopped after reaching the step limit.");
}
