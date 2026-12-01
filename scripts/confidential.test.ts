import { describe, expect, it } from "vitest";
import { describe as say, privateTerms, scan } from "./confidential.mjs";

const files: [string, string][] = [
  ["persona/team-sync/agenda.json", '{ "title": "Open-weight model test" }\n{ "note": "Barron’s style" }'],
  ["app/sync/page.tsx", "<p>Every evening the team meets.</p>"],
];

describe("confidentiality scan", () => {
  it("fails on a private term and names only its position in the list", () => {
    const hits = scan(files, { publicTerms: [], privateTerms: ["unused", "open weight"] });
    expect(hits).toEqual([{ file: "persona/team-sync/agenda.json", line: 1, label: "private term 2" }]);
    expect(say(hits[0]!)).toBe("persona/team-sync/agenda.json:1 matches private term 2");
    expect(say(hits[0]!)).not.toMatch(/open/i);
  });

  it("folds case, accents and curly apostrophes", () => {
    expect(scan(files, { publicTerms: [], privateTerms: ["BARRON'S"] })).toHaveLength(1);
    expect(scan([["a.md", "Café Nord"]], { publicTerms: [], privateTerms: ["cafe nord"] })).toHaveLength(1);
  });

  it("matches whole words only, so a short term never fires inside a longer word", () => {
    expect(scan(files, { publicTerms: [], privateTerms: ["eve"] })).toEqual([]);
    expect(scan([["a.md", "Christmas Eve."]], { publicTerms: [], privateTerms: ["eve"] })).toHaveLength(1);
  });

  it("names public terms, since they are already public", () => {
    expect(say(scan([["a.md", "a lighthouse"]], { publicTerms: ["lighthouse"] })[0]!)).toBe('a.md:1 matches "lighthouse"');
  });

  it("reads private terms from the environment, skipping blanks and comments", () => {
    const terms = privateTerms({ DENYLIST: "# room\nfirst term\n\n second \nfirst term" }, "/nonexistent");
    expect(terms).toEqual(["first term", "second"]);
  });
});
