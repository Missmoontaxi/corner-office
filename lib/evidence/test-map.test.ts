import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { TEST_MAP_DOC, checkTestMap, featureMap, testMapMarkdown, titlesIn, type FeatureMap } from "./test-map";

const root = process.cwd();

describe("the feature-to-test map", () => {
  it("maps every feature to tests that exist, and every test file to a feature", () => {
    expect(checkTestMap(featureMap, root)).toEqual([]);
  });

  it("keeps test-map.md in step with the map", () => {
    // Run pnpm evidence:map after editing evidence/features.json.
    expect(fs.readFileSync(TEST_MAP_DOC, "utf8")).toBe(testMapMarkdown(featureMap));
  });

  it("fails a feature with no test, a test that does not exist, and a test file no feature names", () => {
    const map: FeatureMap = {
      note: "",
      areas: { desk: "The desk" },
      features: [
        { id: "desk.empty", area: "desk", title: "No tests", tests: [] },
        { id: "desk.wrong", area: "desk", title: "A title that is not there", tests: [{ file: "lib/desk/wall.test.ts", name: "hangs three pieces" }] },
        { id: "desk.gone", area: "desk", title: "A file that is not there", tests: [{ file: "lib/desk/gone.test.ts", name: "anything" }] },
      ],
    };
    const problems = checkTestMap(map, root);
    expect(problems).toContain("desk.empty has no test");
    expect(problems).toContain('desk.wrong names a test that lib/desk/wall.test.ts does not have, "hangs three pieces"');
    expect(problems).toContain("desk.gone names lib/desk/gone.test.ts, which does not exist");
    expect(problems).toContain("lib/engine/checks.test.ts covers no feature in the map");
  });

  it("reads test titles in any quote style", () => {
    const text = [`describe("the wall", () => {`, `  it('hangs a piece', () => {});`, "  test(`${width} shuffles`, async () => {});", `  it("says \\"hi\\" twice", () => {});`].join("\n");
    expect(titlesIn(text)).toEqual(["the wall", "hangs a piece", "${width} shuffles", 'says "hi" twice']);
  });
});
