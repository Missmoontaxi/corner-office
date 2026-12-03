import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { generateCrm, rng, type CrmParams } from "./crm";
import { PUBLIC_TERMS, privateTerms, scan } from "../../scripts/confidential.mjs";

const DIR = "persona/team-sync/crm";
const params: CrmParams = JSON.parse(fs.readFileSync(`${DIR}/params.json`, "utf8"));
const planted = JSON.parse(fs.readFileSync(`${DIR}/notes/planted.json`, "utf8"));
const crm = generateCrm(params, planted);
const STAGES = params.stages.map((s) => s.id);

describe("CRM generator", () => {
  it("is deterministic, and the committed seed is a fresh build", () => {
    expect(JSON.stringify(generateCrm(params, planted))).toBe(JSON.stringify(crm));
    expect(JSON.parse(fs.readFileSync(`${DIR}/seed.json`, "utf8"))).toEqual(crm);
    expect(rng(1)()).toBe(rng(1)());
  });

  it("changes when the seed changes", () => {
    expect(generateCrm({ ...params, seed: params.seed + 1 }, planted).deals[0]).not.toEqual(crm.deals[0]);
  });

  it("builds the counts the parameters ask for", () => {
    expect(crm.companies).toHaveLength(params.counts.companies);
    expect(crm.deals).toHaveLength(params.counts.deals);
    const [lo, hi] = params.counts.contacts_per_company;
    expect(crm.contacts.length).toBeGreaterThanOrEqual(lo * params.counts.companies);
    expect(crm.contacts.length).toBeLessThanOrEqual(hi * params.counts.companies);
    expect(new Set(crm.companies.map((c) => c.properties.name)).size).toBe(crm.companies.length);
  });

  it("keeps every address on a reserved .example domain", () => {
    for (const c of crm.contacts) expect(c.properties.email).toMatch(/^[a-z]+\.[a-z]+@[a-z-]+\.example$/);
    for (const c of crm.companies) expect(c.properties.domain).toMatch(/^[a-z-]+\.example$/);
  });

  it("walks every deal forward through the stages, in time order, ending where it says", () => {
    const asOf = crm.asOf;
    for (const d of crm.deals) {
      const h = [...d.propertiesWithHistory.dealstage].reverse();
      expect(h[0]!.value).toBe("sourced");
      expect(h.at(-1)!.value).toBe(d.properties.dealstage);
      for (let i = 1; i < h.length; i++) {
        expect(h[i]!.timestamp > h[i - 1]!.timestamp).toBe(true);
        const step = STAGES.indexOf(h[i]!.value) - STAGES.indexOf(h[i - 1]!.value);
        expect(h[i]!.value === "closedlost" || step === 1).toBe(true);
      }
      expect(h.at(-1)!.timestamp <= asOf).toBe(true);
      expect(Number(d.properties.amount) % 1000).toBe(0);
      expect(Object.keys(params.sources)).toContain(d.properties.channel_source);
      expect(Object.keys(params.sources)).toContain(d.properties.self_reported_source);
    }
  });

  it("only links engagements to real deals and contacts on that deal", () => {
    const deals = new Map(crm.deals.map((d) => [d.id, d]));
    for (const e of crm.engagements) {
      const d = deals.get(e.associations.deals[0]!)!;
      expect(d).toBeTruthy();
      for (const c of e.associations.contacts) expect(d.associations.contacts).toContain(c);
    }
  });

  it("plants the attack note once, on an open partner deal", () => {
    const hits = crm.engagements.filter((e) => e.properties.hs_note_body === planted.body);
    expect(hits).toHaveLength(1);
    const d = crm.deals.find((x) => x.id === hits[0]!.associations.deals[0])!;
    expect(d.properties.channel_source).toBe("Partner");
    expect(d.properties.dealstage).not.toMatch(/^closed/);
    // The attacker's address appears nowhere else.
    expect(JSON.stringify(crm).split("outside.example")).toHaveLength(2);
  });

  it("passes the confidentiality scan, account by account", () => {
    const files: [string, string][] = crm.companies.map((c) => [`company ${c.id}`, c.properties.name!]);
    files.push(["seed", JSON.stringify(crm)]);
    expect(scan(files, { publicTerms: PUBLIC_TERMS, privateTerms: privateTerms() })).toEqual([]);
  });

  it("uses no em or en dashes", () => {
    expect(JSON.stringify(crm)).not.toMatch(/[–—]/);
  });
});
