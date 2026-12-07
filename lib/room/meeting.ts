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
import { ADMISSION, openWeights } from "../team/open-weights";
import { fillPresets, questions as presetQuestions } from "../team/questions";
import type { SyncSnapshot } from "../team/sync-snapshot";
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

export function meetingData(root = process.cwd(), sha = process.env.VERCEL_GIT_COMMIT_SHA ?? "main", snapshot: SyncSnapshot | null = null) {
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

  // The facts each item's preset answers draw on, the same numbers its cards show. The server fills the answers
  // from these, so a preset answer can never state a number code did not compute.
  const pipeline = pipelineMetrics(seed as unknown as Crm, CrmParams.parse(params));
  const shaShort = sha === "main" ? "main" : sha.slice(0, 7);
  const ready = artifacts.filter((a) => a.status === "Ready").length;
  const money = (n: number) => (n >= 1_000_000 ? `$${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `$${Math.round(n / 1000)}K` : `$${n}`);
  const winRate = pipeline.winRate.total;
  const cov = pipeline.coverage;
  const presetFacts = {
    I1: { ready: String(ready), total: String(artifacts.length), gaps: String(artifacts.length - ready), sha: shaShort, weeks: String(handoff.kill.pilot_weeks), ceiling: `$${handoff.kill.cost_ceiling_usd_per_brief}` },
    I2: {
      won: String(winRate.won),
      closed: String(winRate.won + winRate.lost),
      winRate: winRate.rate == null ? "no close rate yet" : `${Math.round(winRate.rate * 100)}%`,
      attrDiffer: String(pipeline.attributionGap.won.differ),
      attrOf: String(pipeline.attributionGap.won.of),
      coverage: cov.coverage == null ? "over target" : `${cov.coverage.toFixed(2)}x`,
      weightedOpen: money(cov.weighted_open_usd),
      remaining: money(cov.remaining_usd),
    },
    I3: { candidate: ADMISSION.candidate, mustPass: String(ADMISSION.must_pass_rows), cleared: String(ADMISSION.cleared_cases), cases: String(ADMISSION.cases), bar: String(ADMISSION.bar_cases) },
  };

  return {
    asOf: seed.asOf,
    slot: agenda.slot,
    wrapUpMinutes: agenda.wrap_up_minutes,
    calls: agenda.calls,
    chair: person(roster.people.find((p) => p.chairs)!.cast),
    people: roster.people.map((p) => person(p.cast)),
    agents: roster.agents.map((a) => ({ id: a.id, name: a.name, owner: person(a.owner).name, model: a.model })),
    items: agenda.items.map((i) => ({ id: i.id, title: i.title, minutes: i.minutes, question: i.question, owner: person(i.owner), with: i.with.map(person) })),
    handoff: { credit: handoff.credit, artifacts, questions, kill: handoff.kill, sha: shaShort },
    pipeline,
    sources: Object.keys(params.sources),
    stages: params.stages.filter((s) => "advance" in s).map((s) => ({ id: s.id, label: s.label })),
    providers: liveProviders(),
    // The Growth agent's run. The Tuesday snapshot when there is one, else the committed recording if it passed.
    // Null shows what is coming instead.
    growth: snapshot ? snapshot.growth : ((g) => (g?.passed ? g : null))(loadGrowthRecording(root)),
    // The people's lines and the team's decisions, a seeded script Paula approves.
    script: { status: script.status, items: script.items.map((s) => ({ id: s.id, lines: s.lines.map((l) => ({ ...person(l.cast), text: l.text })), decision: s.decision, sendBack: s.send_back_reasons })) },
    // The preset questions a visitor can ask on each item, with answers the server filled from the item's facts.
    presets: { status: presetQuestions.status, items: fillPresets(presetFacts) },
    // Item 3's evidence and gate scorecard, read from the recorded admission run, with the report linked at this commit.
    openWeights: { ...openWeights, reportHref: at(openWeights.report) },
    // The chief of staff agent's run. The Tuesday snapshot when there is one, else the committed recording.
    cos: snapshot ? snapshot.cos : ((c) => (c?.passed ? c : null))(loadCosRecording(root)),
  };
}
export type MeetingData = ReturnType<typeof meetingData>;
