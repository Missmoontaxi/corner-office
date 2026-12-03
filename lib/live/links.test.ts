import { describe, expect, it, vi } from "vitest";
import { budgets, isOpen, makeToken, newId, runsLeft, verifyToken, type LinkRecord } from "./links";

const SECRET = "x".repeat(40);
const OTHER = "y".repeat(40);

describe("link tokens", () => {
  it("round-trips an id", () => {
    const id = newId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{10}$/);
    expect(verifyToken(makeToken(id, SECRET), SECRET)).toBe(id);
  });
  it("turns away a forged, altered or malformed token", () => {
    const id = newId();
    const t = makeToken(id, SECRET);
    expect(verifyToken(makeToken(id, OTHER), SECRET)).toBeNull();
    expect(verifyToken(`${newId()}.${t.split(".")[1]}`, SECRET)).toBeNull();
    expect(verifyToken(t.slice(0, -1), SECRET)).toBeNull();
    expect(verifyToken("", SECRET)).toBeNull();
    expect(verifyToken(undefined, SECRET)).toBeNull();
  });
  it("refuses everything without a secret", () => {
    expect(verifyToken(makeToken(newId(), SECRET), null)).toBeNull();
  });
});

describe("runs left", () => {
  const now = Date.parse("2026-11-06T15:00:00Z");
  const base: LinkRecord = { id: "a", name: "Sam", label: "", tier: "standard", lens: "founder", view: "country", envelope: 1_000_000, spent: 0, runs: 0, created: now, expires: now + 86_400_000, revoked: false };
  it("matches the plan's meter, 7 on $1 and 21 on $3", () => {
    expect(budgets().run_worst_case).toBe(0.14);
    expect(runsLeft(base, now)).toBe(7);
    expect(runsLeft({ ...base, tier: "vip", envelope: 3_000_000 }, now)).toBe(21);
    expect(runsLeft({ ...base, spent: 90_000, runs: 1 }, now)).toBe(6);
  });
  it("is zero when revoked or expired", () => {
    expect(runsLeft({ ...base, revoked: true }, now)).toBe(0);
    expect(isOpen({ ...base, expires: now }, now)).toBe(false);
  });
});

describe("reserveLink", () => {
  it("reserves the worst case of every run in one atomic call, counting the tap once toward the per-minute limit", async () => {
    vi.resetModules();
    const calls: unknown[][] = [];
    vi.doMock("./redis", () => ({ redis: async (cmd: unknown[]) => (calls.push(cmd), 1) }));
    const { reserveLink: reserve, runWorstCaseMicro } = await import("./links");
    const r = await reserve("abcdefghij", Date.now(), 2);
    expect(r).toMatchObject({ ok: true, reserved: 2 * runWorstCaseMicro() });
    expect(calls).toHaveLength(1);
    const args = calls[0]!;
    // EVAL, script, 6 keys, then ARGV. ARGV[1] is the reserve and ARGV[8] the run count.
    expect(args[0]).toBe("EVAL");
    expect(args[9]).toBe(2 * runWorstCaseMicro());
    expect(args[16]).toBe(2);
    vi.doUnmock("./redis");
  });
});

describe("extendLink", () => {
  const day = 86_400_000;
  const stored = (expires: number, revoked = "0") =>
    ["name", "Test", "tier", "vip", "lens", "enterprise", "view", "city", "envelope", "3000000", "spent", "0", "runs", "0", "created", "1", "expires", String(expires), "revoked", revoked];

  async function withRedis(hash: string[]) {
    vi.resetModules();
    const calls: unknown[][] = [];
    vi.doMock("./redis", () => ({ redis: async (cmd: unknown[]) => (calls.push(cmd), cmd[0] === "HGETALL" ? hash : 1) }));
    const { extendLink } = await import("./links");
    return { extendLink, calls };
  }

  it("moves only the end date of an open link", async () => {
    const now = 10 * day;
    const { extendLink, calls } = await withRedis(stored(now + day));
    const l = await extendLink("abcdefghij", 31, now);
    expect(l?.expires).toBe(now + 32 * day);
    expect(calls.at(-1)).toEqual(["HSET", "link:abcdefghij", "expires", String(now + 32 * day)]);
    vi.doUnmock("./redis");
  });

  it("leaves revoked and expired links closed", async () => {
    const now = 10 * day;
    expect(await (await withRedis(stored(now + day, "1"))).extendLink("abcdefghij", 31, now)).toBeNull();
    expect(await (await withRedis(stored(now - day))).extendLink("abcdefghij", 31, now)).toBeNull();
    await expect((await withRedis(stored(now + day))).extendLink("abcdefghij", 0, now)).rejects.toThrow();
    vi.doUnmock("./redis");
  });
});
