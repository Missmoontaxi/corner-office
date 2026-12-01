import { describe, expect, it } from "vitest";
import { policy } from "./policy";
import { judgesFor, route } from "./router";

const candidates = () => Object.entries(policy().models.models).filter(([, m]) => m.roles?.includes("candidate")).map(([id]) => id);

describe("candidates", () => {
  it("has the two models on trial in issue 25", () => {
    expect(candidates().sort()).toEqual(["gemini-3.8-flash", "gpt-oss-120b"]);
  });

  it("never appear in an alias, so no live route can pick them", () => {
    const named = Object.values(policy().models.aliases).flatMap((a) => [a.primary, a.fallback]);
    for (const c of candidates()) expect(named).not.toContain(c);
  });

  it("leave every task's route unchanged", () => {
    for (const task of Object.keys(policy().routing.tasks)) {
      for (const m of route(task, { owner: true, mode: "deep" }).chain) expect(candidates()).not.toContain(m);
    }
    expect(route("desk.brief.precompute").chain[0]).toBe("gpt-6.1-sol");
  });

  it("run only on the hosts they name", () => {
    for (const c of candidates()) expect(policy().models.models[c]!.hosts?.length).toBeGreaterThan(0);
  });
});

describe("judgesFor", () => {
  it("keeps the named judge for Claude and GPT, never the same maker", () => {
    expect(judgesFor("judge.ci", "claude-sonnet-5-5")).toEqual(["gpt-6.1-sol"]);
    expect(judgesFor("judge.ci", "gpt-6.1-sol")).toEqual(["claude-sonnet-5-5"]);
  });

  it("judges gpt-oss by its maker, so Sonnet grades it and Sol does not", () => {
    expect(judgesFor("judge.ci", "gpt-oss-120b")).toEqual(["claude-sonnet-5-5"]);
  });

  it("has both named judges grade Gemini, since neither shares its maker", () => {
    expect(judgesFor("judge.ci", "gemini-3.8-flash").sort()).toEqual(["claude-sonnet-5-5", "gpt-6.1-sol"]);
  });
});
