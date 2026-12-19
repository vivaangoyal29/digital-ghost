import type { Finding, Severity } from "./types";

const DEMO = !process.env.HIBP_API_KEY;

const SENSITIVE: Record<string, Severity> = {
  Passwords: "critical",
  "Password hints": "high",
  "Credit cards": "critical",
  "Physical addresses": "high",
  "Phone numbers": "high",
  "Dates of birth": "high",
  "Government issued IDs": "critical",
  "IP addresses": "medium",
  "Email addresses": "low",
  Usernames: "low",
  Names: "low",
};

function worst(types: string[]): Severity {
  const order: Severity[] = ["low", "medium", "high", "critical"];
  return types.reduce<Severity>((acc, t) => {
    const s = SENSITIVE[t] ?? "low";
    return order.indexOf(s) > order.indexOf(acc) ? s : acc;
  }, "low");
}

const DEMO_BREACHES = [
  { Name: "Adobe", BreachDate: "2013-10-04", DataClasses: ["Email addresses", "Password hints", "Passwords", "Usernames"] },
  { Name: "LinkedIn", BreachDate: "2016-05-17", DataClasses: ["Email addresses", "Passwords"] },
  { Name: "Canva", BreachDate: "2019-05-24", DataClasses: ["Email addresses", "Names", "Passwords", "Usernames"] },
  { Name: "Dubsmash", BreachDate: "2018-12-01", DataClasses: ["Email addresses", "Phone numbers", "Passwords"] },
];

export async function checkBreaches(email: string): Promise<Finding[]> {
  let breaches: { Name: string; BreachDate: string; DataClasses: string[] }[] = DEMO_BREACHES;
  if (!DEMO) {
    const r = await fetch(
      `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
      { headers: { "hibp-api-key": process.env.HIBP_API_KEY!, "user-agent": "digital-ghost" } },
    );
    if (r.status === 404) return [];
    if (!r.ok) throw new Error(`HIBP returned ${r.status}`);
    breaches = await r.json();
  }
  return breaches.map((b) => ({
    id: `breach-${b.Name}`,
    source: "breach" as const,
    title: `${b.Name} data breach`,
    detail: `Exposed: ${b.DataClasses.join(", ")}`,
    severity: worst(b.DataClasses),
    dataTypes: b.DataClasses,
    date: b.BreachDate,
    url: `https://haveibeenpwned.com/PwnedWebsites#${b.Name}`,
  }));
}

const SITES: { name: string; url: (u: string) => string }[] = [
  { name: "GitHub", url: (u) => `https://github.com/${u}` },
  { name: "Reddit", url: (u) => `https://www.reddit.com/user/${u}` },
  { name: "Medium", url: (u) => `https://medium.com/@${u}` },
  { name: "Dev.to", url: (u) => `https://dev.to/${u}` },
  { name: "GitLab", url: (u) => `https://gitlab.com/${u}` },
  { name: "Keybase", url: (u) => `https://keybase.io/${u}` },
  { name: "HackerNews", url: (u) => `https://news.ycombinator.com/user?id=${u}` },
  { name: "Docker Hub", url: (u) => `https://hub.docker.com/u/${u}` },
  { name: "npm", url: (u) => `https://www.npmjs.com/~${u}` },
  { name: "Replit", url: (u) => `https://replit.com/@${u}` },
  { name: "Pinterest", url: (u) => `https://www.pinterest.com/${u}/` },
  { name: "SoundCloud", url: (u) => `https://soundcloud.com/${u}` },
];

export async function checkUsernames(username: string): Promise<Finding[]> {
  if (!/^[\w.-]{2,32}$/.test(username)) return [];
  const results = await Promise.all(
    SITES.map(async (s) => {
      const url = s.url(username);
      try {
        const r = await fetch(url, {
          method: "GET",
          redirect: "manual",
          signal: AbortSignal.timeout(5000),
          headers: { "user-agent": "Mozilla/5.0 (digital-ghost privacy self-check)" },
        });
        return r.status === 200 ? { s, url } : null;
      } catch {
        return null;
      }
    }),
  );
  return results.filter(Boolean).map((x) => ({
    id: `user-${x!.s.name}`,
    source: "username" as const,
    title: `Public ${x!.s.name} profile`,
    detail: `A profile named "${username}" exists on ${x!.s.name}. Anyone can link it to your other accounts.`,
    severity: "low" as const,
    url: x!.url,
  }));
}

export async function searchWeb(query: string): Promise<Finding[]> {
  const key = process.env.BRAVE_API_KEY;
  if (!key) {
    return [
      {
        id: "web-demo-1",
        source: "web",
        title: "Mention on a public forum",
        detail: `Search for ${query} turned up an old forum post that shows your email address in plain text.`,
        severity: "medium",
        url: "https://example.com/forum/old-thread",
      },
      {
        id: "web-demo-2",
        source: "web",
        title: "Conference attendee list",
        detail: "Your name and employer appear on a publicly indexed attendee list.",
        severity: "medium",
        url: "https://example.com/conf/attendees",
      },
    ];
  }
  const r = await fetch(`https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=8`, {
    headers: { "X-Subscription-Token": key, accept: "application/json" },
  });
  if (!r.ok) throw new Error(`Search returned ${r.status}`);
  const j = await r.json();
  const hits: { title: string; url: string; description?: string }[] = j.web?.results ?? [];
  return hits.map((h, i) => ({
    id: `web-${i}-${h.url}`,
    source: "web" as const,
    title: h.title,
    detail: (h.description ?? "").replace(/<[^>]+>/g, "").slice(0, 200),
    severity: "low" as const,
    url: h.url,
  }));
}

const BROKERS = [
  { name: "Spokeo", optOut: "https://www.spokeo.com/optout" },
  { name: "Whitepages", optOut: "https://www.whitepages.com/suppression-requests" },
  { name: "BeenVerified", optOut: "https://www.beenverified.com/app/optout/search" },
  { name: "Intelius", optOut: "https://www.intelius.com/opt-out" },
  { name: "Radaris", optOut: "https://radaris.com/control/privacy" },
  { name: "TruePeopleSearch", optOut: "https://www.truepeoplesearch.com/removal" },
  { name: "FastPeopleSearch", optOut: "https://www.fastpeoplesearch.com/removal" },
  { name: "MyLife", optOut: "https://www.mylife.com/privacy-policy/" },
];

// We cannot legally or reliably scrape brokers, so this returns the known list
// of brokers with opt-out links. The agent flags them as "likely listed".
export async function checkDataBrokers(name: string): Promise<Finding[]> {
  return BROKERS.map((b) => ({
    id: `broker-${b.name}`,
    source: "broker" as const,
    title: `${b.name} may list "${name}"`,
    detail: "People-search sites commonly publish name, address, age and relatives. Check and request removal.",
    severity: "medium" as const,
    url: b.optOut,
  }));
}
