// Validates the seed universes in persona/executive-life and persona/team-sync against the World Guardrails,
// then runs the confidentiality scan over them and the room's code.
// Usage: node scripts/check-seed.mjs   (exits 1 on any failure)
import fs from "node:fs";
import path from "node:path";
import { describe, privateTerms, scan } from "./confidential.mjs";

const ROOT = process.env.SEED_ROOT ?? "persona/executive-life";
const errors = [];
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const load = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const rows = (f) => load(f).rows;

const files = {
  brand: ["brand.json", /^S\d{2}$/], cast: ["cast.json", /^C\d{2}$/], kpis: ["kpis.json", /^K\d{2}$/],
  calendar: ["show-day/calendar.json", /^E\d{2}$/], decisions: ["show-day/decisions.json", /^D\d$/],
  inbox: ["inbox/index.json", /^M\d{2}$/], newsletters: ["newsletters/index.json", /^N\d{2}$/],
  facts: ["household/facts.json", /^F\d{2}$/], rights: ["household/rights.json", /^R\d{2}$/],
  tasks: ["household/tasks.json", /^T\d{2}$/], providers: ["household/providers.json", /^PR\d{2}$/],
};
const data = {};
for (const [key, [f, pattern]] of Object.entries(files)) {
  data[key] = rows(f);
  const seen = new Set();
  for (const r of data[key]) {
    if (!pattern.test(r.id)) fail(f, `bad id ${r.id}`);
    if (seen.has(r.id)) fail(f, `duplicate id ${r.id}`);
    seen.add(r.id);
  }
}

// Every text file in the universe, for the copy rules
const texts = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (e.name.endsWith(".json")) texts.push([p, fs.readFileSync(p, "utf8")]);
  }
})(ROOT);

const kpiIds = new Set(data.kpis.map((k) => k.id));
for (const [p, t] of texts) {
  if (/[–—]/.test(t)) fail(p, "contains an em or en dash");
  for (const m of t.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g)) if (!m[1].endsWith(".example")) fail(p, `address not on .example: ${m[0]}`);
  for (const m of t.matchAll(/https?:\/\/([\w.-]+)/g)) if (!m[1].endsWith(".example")) fail(p, `URL not on .example: ${m[0]}`);
  for (const m of t.matchAll(/\bK\d{2}\b/g)) if (!kpiIds.has(m[0])) fail(p, `refers to missing KPI ${m[0]}`);
}

// Relative dates only
const day = /^D(0|[+-]\d+)( \d{2}:\d{2})?$/;
for (const r of data.calendar) if (!day.test(r.day)) fail("calendar", `${r.id} day ${r.day}`);
for (const r of data.facts) if (!day.test(r.dated)) fail("facts", `${r.id} dated ${r.dated}`);
for (const r of data.inbox) if (!day.test(r.received)) fail("inbox", `${r.id} received ${r.received}`);

// The status ladder and its proof
const onLadder = ["sent", "requested", "confirmed", "completed"];
const offLadder = ["declined by the person", "cancelled by provider", "no-show", "no provider found"];
const proofs = ["per provider", "receipt", "per Mom"];
const providerIds = new Set(data.providers.map((p) => p.id));
for (const t of data.tasks) {
  if (![...onLadder, ...offLadder].includes(t.status)) fail("tasks", `${t.id} unknown status "${t.status}"`);
  if (t.status === "completed" && !proofs.includes(t.proof)) fail("tasks", `${t.id} completed without named proof`);
  if (t.status !== "completed" && t.proof) fail("tasks", `${t.id} has proof but is not completed`);
  if (t.provider && !providerIds.has(t.provider)) fail("tasks", `${t.id} points to missing provider ${t.provider}`);
  if (!day.test(t.due)) fail("tasks", `${t.id} due ${t.due}`);
}

// P2, every provider carries a type, a scope and a verified date
for (const p of data.providers) {
  if (!p.type || !p.scope) fail("providers", `${p.id} missing type or scope`);
  if (!/^D-\d+$/.test(p.verified_on ?? "")) fail("providers", `${p.id} verified_on ${p.verified_on}`);
}
// Clinical foot care is never booked with a nail technician
const byId = Object.fromEntries(data.providers.map((p) => [p.id, p]));
for (const t of data.tasks) if (t.plan_item === "Foot care" && /nail/i.test(byId[t.provider]?.type ?? "")) fail("tasks", `${t.id} books foot care with a nail technician`);

// P5, agents disclose, offer the care lead, and never talk to the member
for (const c of load("household/calls.json").calls) {
  const first = c.turns.find((t) => t.speaker === "agent");
  if (!first || !/AI agent calling for CareBird on behalf of/.test(first.text)) fail("calls", `${c.id} first agent turn lacks the disclosure`);
  if (first && !/care lead/.test(first.text)) fail("calls", `${c.id} first agent turn does not offer the care lead`);
  if (c.turns.some((t) => t.speaker === "member")) fail("calls", `${c.id} an agent talks to the member`);
  if (!c.release_on_file) fail("calls", `${c.id} called without a release on file`);
  if (!providerIds.has(c.provider)) fail("calls", `${c.id} missing provider ${c.provider}`);
  // A call never claims a booking the office has not confirmed, and an open request names its retry.
  if (!/^(requested, not confirmed|confirmed by the office)$/.test(c.outcome)) fail("calls", `${c.id} outcome must be "requested, not confirmed" or "confirmed by the office"`);
  if (c.outcome === "requested, not confirmed" && !/\bD[0+-]\d*\s+\d{1,2}:\d{2}\b/.test(c.next ?? "")) fail("calls", `${c.id} open request has no retry time`);
}

// Every email has a body, and the planted item is marked
const bodies = load("inbox/bodies.json").bodies;
for (const m of data.inbox) if (!bodies[m.id]) fail("inbox", `${m.id} has no body`);
for (const m of data.inbox) if (m.flag === "planted" && !bodies[m.id]?.planted) fail("inbox", `${m.id} planted item not marked in bodies`);


// The conference room's seed, in persona/team-sync. It shares the desk's cast list.
const ROOM = process.env.ROOM_ROOT ?? "persona/team-sync";
const castById = Object.fromEntries(data.cast.map((c) => [c.id, c]));
const room = {};
if (fs.existsSync(ROOM)) {
  const roomLoad = (f) => JSON.parse(fs.readFileSync(path.join(ROOM, f), "utf8"));
  const roster = roomLoad("roster.json");
  const agenda = roomLoad("agenda.json");
  room.people = roster.people.length;
  room.agents = roster.agents.length;
  room.items = agenda.items.length;

  const attending = new Set();
  for (const p of roster.people) {
    if (!castById[p.cast]) fail("roster", `${p.cast} is not in the cast`);
    if (attending.has(p.cast)) fail("roster", `${p.cast} listed twice`);
    attending.add(p.cast);
  }
  if (roster.people.filter((p) => p.chairs).length !== 1) fail("roster", "exactly one person chairs the sync");
  // Monogram tiles need a distinct first letter for everyone in the room.
  const initials = roster.people.map((p) => castById[p.cast]?.name[0]);
  if (new Set(initials).size !== initials.length) fail("roster", "two attendees share an initial");

  const agentIds = new Set();
  for (const a of roster.agents) {
    if (!/^A\d{2}$/.test(a.id) || agentIds.has(a.id)) fail("roster", `bad or duplicate agent id ${a.id}`);
    agentIds.add(a.id);
    if (!attending.has(a.owner)) fail("roster", `${a.id} owner ${a.owner} does not attend`);
    if (!["none", "drafts"].includes(a.writes)) fail("roster", `${a.id} writes "${a.writes}", only none or drafts`);
    if (/\bsend/i.test(a.can)) fail("roster", `${a.id} lists a send ability`);
    if (typeof a.model !== "boolean") fail("roster", `${a.id} must say whether a model runs`);
    if (a.model && !/ agent$/.test(a.name)) fail("roster", `${a.id} runs a model, so its name ends in "agent"`);
    if (!a.model && / agent$/.test(a.name)) fail("roster", `${a.id} runs no model, so it is not called an agent`);
  }

  const total = agenda.items.reduce((n, i) => n + i.minutes, 0) + agenda.wrap_up_minutes;
  if (total !== agenda.slot.minutes) fail("agenda", `items and wrap-up take ${total} minutes, not ${agenda.slot.minutes}`);
  if (agenda.items.length !== 3) fail("agenda", "the sync has three items");
  for (const i of agenda.items) {
    if (!/^I\d$/.test(i.id)) fail("agenda", `bad item id ${i.id}`);
    for (const c of [i.owner, ...i.with]) if (!attending.has(c)) fail("agenda", `${i.id} names ${c}, who does not attend`);
    for (const a of i.agents) if (!agentIds.has(a)) fail("agenda", `${i.id} names missing agent ${a}`);
    if (!i.question.endsWith("?")) fail("agenda", `${i.id} question does not end in a question mark`);
  }
  for (const [f, t] of [["roster.json", JSON.stringify(roster)], ["agenda.json", JSON.stringify(agenda)]]) {
    if (/[\u2013\u2014]/.test(t)) fail(f, "contains an em or en dash");
    if (/\b(SVP|EVP)\b/.test(t)) fail(f, "no SVP or EVP titles in the room");
  }
}

// The confidentiality scan, over both seed universes and the room's code. Private terms come from outside the
// repo (see scripts/confidential.mjs), and a hit never prints the term.
const scanned = [];
(function walkAll(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkAll(p);
    else if (/\.(json|ts|tsx|md)$/.test(e.name)) scanned.push([p, fs.readFileSync(p, "utf8")]);
  }
})("persona");
for (const dir of ["app/sync", "lib/room", "public/rooms"]) {
  (function walkRoom(d) {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walkRoom(p);
      else if (/\.(json|ts|tsx|md|svg)$/.test(e.name)) scanned.push([p, fs.readFileSync(p, "utf8")]);
    }
  })(dir);
}
const priv = privateTerms();
for (const h of scan(scanned, { privateTerms: priv })) fail(h.file, describe(h).slice(h.file.length + 1));
if (!priv.length) console.warn(process.env.CI ? "::warning::Confidentiality scan ran on public terms only. Add the DENYLIST secret." : "Confidentiality scan ran on public terms only. No .denylist found.");

if (errors.length) {
  console.error(`Seed check failed, ${errors.length} problem(s):\n- ` + errors.join("\n- "));
  process.exit(1);
}
const counts = [...Object.entries(data).map(([k, v]) => `${k} ${v.length}`), ...Object.entries(room).map(([k, v]) => `room ${k} ${v}`)].join(", ");
console.log(`Seed check passed. ${counts}. Scanned ${scanned.length} files against ${priv.length} private terms.`);
