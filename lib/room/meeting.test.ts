import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO, liveProviders, meetingData } from "./meeting";
import { loadCosRecording } from "../team/cos";
import { loadGrowthRecording } from "../team/growth";

const planted = JSON.parse(fs.readFileSync("persona/team-sync/crm/notes/planted.json", "utf8")).body as string;

describe("the meeting's data", () => {
  const d = meetingData(process.cwd(), "0123456789abcdef");
  const sent = JSON.stringify(d);

  it("never carries the CRM's notes, the planted text or an outside address to the browser", () => {
    expect(sent).not.toContain(planted.slice(0, 40));
    expect(sent).not.toContain("hs_note_body");
    expect(sent).not.toMatch(/@[a-z-]+\.(com|org|net)\b/);
    expect(sent).not.toContain("outside.example");
  });

  it("names the three items, their owners and the chair from the shared cast", () => {
    expect(d.items.map((i) => i.title)).toEqual(["Morning Brief handoff", "Growth pipeline", "Open-weight model test"]);
    expect(d.items.map((i) => i.owner.name)).toEqual(["Sanjay", "Tomás", "Wen"]);
    expect(d.chair.name).toBe("Jordan");
    expect(d.people).toHaveLength(6);
  });

  it("links every artifact file at the pinned commit, as a folder or a file", () => {
    const proto = d.handoff.artifacts.find((a) => a.id === "prototype")!;
    expect(proto.links.find((l) => l.file === "lib/engine/")!.href).toBe(`${REPO}/tree/0123456789abcdef/lib/engine`);
    expect(proto.links.find((l) => l.file === "package.json")!.href).toBe(`${REPO}/blob/0123456789abcdef/package.json`);
    expect(d.handoff.sha).toBe("0123456");
  });

  it("marks an artifact a Gap when a file is missing, and its questions with it", () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "room-"));
    const none = meetingData(empty, "main");
    expect(none.handoff.artifacts.every((a) => a.status === "Gap")).toBe(true);
    expect(none.handoff.questions.every((q) => q.status === "Gap")).toBe(true);
    const contracts = d.handoff.artifacts.find((a) => a.id === "data_contracts")!;
    expect(contracts).toMatchObject({ status: "Ready", missing: [] });
    expect(d.handoff.questions.find((q) => q.id === "Q2")!.status).toBe("Pending");
  });

  it("counts the makers serving live routes for the footer", () => {
    expect(liveProviders()).toBe(2);
    expect(d.providers).toBe(2);
  });

  it("serves the Tuesday snapshot's runs over the committed recordings when there is one", () => {
    const growth = loadGrowthRecording()!;
    const cos = { ...loadCosRecording()!, runAt: "2099-01-01T00:00:00.000Z" };
    const snap = { kind: "sync-snapshot" as const, version: 1 as const, runAt: cos.runAt, growth, cos };
    const withSnap = meetingData(process.cwd(), "main", snap);
    expect(withSnap.cos?.runAt).toBe("2099-01-01T00:00:00.000Z");
    expect(withSnap.growth).toBe(growth);
    // With no snapshot it falls back to the committed recording, a freshly parsed run.
    expect(meetingData().cos?.runAt).not.toBe("2099-01-01T00:00:00.000Z");
  });

  it("carries item 3's admission evidence with the report linked at the pinned commit", () => {
    expect(d.openWeights.summary).toMatchObject({ clearedCases: 2, barCases: 8, admitted: false });
    expect(d.openWeights.reportHref).toBe(`${REPO}/blob/0123456789abcdef/docs/evals/2026-12-01-candidates-admission.md`);
  });

  it("brings the pipeline numbers and the open stages in order", () => {
    expect(d.stages.map((s) => s.id)).toEqual(["sourced", "qualified", "discovery", "pilot", "proposal"]);
    expect(d.pipeline.winRate.total).toMatchObject({ won: 22, lost: 33 });
    expect(d.pipeline.prep?.hours_saved_quarter).toBe(54);
  });
});
