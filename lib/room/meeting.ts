// Everything the meeting on the room's display shows, built on the server (Conference room spec 3.8, 5 and 6).
// The page passes only this object to the browser. The CRM seed, which carries the planted note, never leaves the
// server, and every number here comes from code.
import fs from "node:fs";
import path from "node:path";
import agenda from "../../persona/team-sync/agenda.json";
import roster from "../../persona/team-sync/roster.json";
import cast from "../../persona/executive-life/cast.json";
import params from "../../persona/team-sync/crm/params.json";
import seed from "../../persona/team-sync/crm/seed.json";
import { CrmParams, type Crm } from "./crm";
import { handoff } from "../team/handoff";
import { pipelineMetrics } from "../team/pipeline-metrics";
import { loadGrowthRecording } from "../team/growth";
import { loadCosRecording } from "../team/cos";
import { script } from "../team/script";
import { policy } from "../engine/policy";

export const REPO = "https://github.com/Missmoontaxi/corner-office";

type CastRow = { id: string; name: string; role: string };
const castById = new Map((cast.rows as CastRow[]).map((c) => [c.id, c]));
// The first clause of a cast member's role, so a tile reads "COO and Head of Operations" rather than the whole note.
const person = (id: string) => {
  const c = castById.get(id);
  if (!c) throw new Error(`No cast member ${id}`);
  return { id, name: c.name, role: c.role.split(". ")[0]! };
};

// An artifact is Ready when every file it names exists at this commit, and a Gap otherwise. The evidence bundle in
// #18 refines this with tests and numbers. Until then each question's numbers read as pending.
function artifactStatus(files: string[], root: string) {
  const missing = files.filter((f) => !fs.existsSync(path.join(root, f)));
  return { status: missing.length ? ("Gap" as const) : ("Ready" as const), missing };
}

// Model makers serving live routes, for the honesty footer. Candidates serve no route, so they are not counted.
export function liveProviders() {
  const { models } = policy();
  const live = new Set(Object.values(models.aliases).flatMap((a) => [a.primary, a.fallback].filter(Boolean) as string[]));
  return new Set([...live].map((m) => models.models[m]!.vendor)).size;
}

export function meetingData(root = process.cwd(), sha = process.env.VERCEL_GIT_COMMIT_SHA ?? "main") {
  const at = (f: string) => `${REPO}/${f.endsWith("/") ? "tree" : "blob"}/${sha}/${f.replace(/\/$/, "")}`;
  const artifacts = handoff.artifacts.map((a) => {
    const s = artifactStatus(a.files, root);
    return { ...a, ...s, links: a.files.map((f) => ({ file: f, href: at(f), missing: s.missing.includes(f) })) };
  });
  const byId = new Map(artifacts.map((a) => [a.id, a]));
  const questions = handoff.questions.map((q) => {
    const gap = q.artifacts.some((a) => byId.get(a)!.status === "Gap");
    return { ...q, lensLabel: handoff.lenses[q.lens], status: gap ? ("Gap" as const) : ("Pending" as const) };
  });

  return {
    asOf: seed.asOf,
    slot: agenda.slot,
    wrapUpMinutes: agenda.wrap_up_minutes,
    calls: agenda.calls,
    chair: person(roster.people.find((p) => p.chairs)!.cast),
    people: roster.people.map((p) => person(p.cast)),
    agents: roster.agents.map((a) => ({ id: a.id, name: a.name, owner: person(a.owner).name, model: a.model })),
    items: agenda.items.map((i) => ({ id: i.id, title: i.title, minutes: i.minutes, question: i.question, owner: person(i.owner), with: i.with.map(person) })),
    handoff: { credit: handoff.credit, artifacts, questions, kill: handoff.kill, sha: sha === "main" ? "main" : sha.slice(0, 7) },
    pipeline: pipelineMetrics(seed as unknown as Crm, CrmParams.parse(params)),
    sources: Object.keys(params.sources),
    stages: params.stages.filter((s) => "advance" in s).map((s) => ({ id: s.id, label: s.label })),
    providers: liveProviders(),
    // The Growth agent's run, only when it passed every must-pass check. Null shows what is coming instead.
    growth: ((g) => (g?.passed ? g : null))(loadGrowthRecording(root)),
    // The people's lines and the team's decisions, a seeded script Paula approves.
    script: { status: script.status, items: script.items.map((s) => ({ id: s.id, lines: s.lines.map((l) => ({ ...person(l.cast), text: l.text })), decision: s.decision, sendBack: s.send_back_reasons })) },
    // The chief of staff agent's run, only when it passed every must-pass check.
    cos: ((c) => (c?.passed ? c : null))(loadCosRecording(root)),
  };
}
export type MeetingData = ReturnType<typeof meetingData>;
