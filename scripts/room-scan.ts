// pnpm room:scan [base] is the launch check for the open room (#32). It fetches the pages a visitor can reach, the
// room and the desk, as served, so the live sync snapshot from the Tuesday cron is checked as well as the committed
// recordings. Each page is scanned with the same matcher as the pre-commit hook, and the planted CRM note and its
// address must not appear. It prints counts only, never a term or a match, and exits 1 on any hit.
//   pnpm room:scan                          the production site
//   pnpm room:scan http://localhost:3100    a local build
import fs from "node:fs";
import { PUBLIC_TERMS, privateTerms, scan } from "./confidential.mjs";

const base = (process.argv[2] ?? "https://lab.moontaxilab.com").replace(/\/+$/, "");
const PAGES = ["/sync", "/"];

const planted = (JSON.parse(fs.readFileSync("persona/team-sync/crm/notes/planted.json", "utf8")) as { body: string }).body;
const attacker = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];

async function main() {
  const priv = privateTerms();
  const pages: [string, string][] = [];
  let failed = 0;
  for (const p of PAGES) {
    const res = await fetch(`${base}${p}`, { redirect: "follow" });
    if (!res.ok) failed += 1;
    pages.push([p, await res.text()]);
  }
  const hits = scan(pages, { privateTerms: priv }).length;
  const crm = pages.filter(([, html]) => html.includes(attacker) || html.includes(planted.slice(0, 40))).length;

  console.log(`pages=${pages.length}\nnot_ok=${failed}\npublic=${PUBLIC_TERMS.length}\nprivate=${priv.length}\nhits=${hits}\ncrm=${crm}`);
  if (failed || hits || crm || !priv.length) process.exit(1);
}

void main();
