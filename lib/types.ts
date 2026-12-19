export type Severity = "low" | "medium" | "high" | "critical";

export type Finding = {
  id: string;
  source: "breach" | "username" | "web" | "broker";
  title: string;
  detail: string;
  severity: Severity;
  dataTypes?: string[];
  url?: string;
  date?: string;
};

export type Action = {
  id: string;
  title: string;
  why: string;
  severity: Severity;
  link?: string;
};

export type ScanEvent =
  | { type: "status"; message: string }
  | { type: "thought"; message: string }
  | { type: "tool"; name: string; input: unknown }
  | { type: "finding"; finding: Finding }
  | { type: "summary"; text: string }
  | { type: "result"; score: number; grade: string; actions: Action[] }
  | { type: "error"; message: string };

export type Identity = { email: string; name?: string; username?: string };
