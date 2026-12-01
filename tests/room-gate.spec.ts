// The conference room stays owner-only until it opens (issue #23). A visitor without the owner cookie, a personal
// link's cookie included, gets the standard not-found page at every room address, and the desk never links there.
import { expect, test } from "@playwright/test";
import { OWNER_COOKIE, cookieValue } from "../lib/live/owner";

const ROOM = ["/sync", "/sync/", "/sync/handoff", "/sync/country/day/handoff", "/sync?open=sync"];
const SHELL = "Team sync";

test.describe("room gate", () => {
  for (const path of ROOM) {
    test(`a visitor gets not-found at ${path}`, async ({ request }) => {
      // Redirects are followed, since Next sends every trailing-slash address to its bare form the same way.
      const res = await request.get(path);
      expect(res.status()).toBe(404);
      const body = await res.text();
      expect(body).not.toContain(SHELL);
      expect(body.toLowerCase()).not.toContain("coming soon");
    });
  }

  test("a personal link's cookie or a forged owner cookie does not open it", async ({ request }) => {
    for (const cookie of ["co_link=anything", `${OWNER_COOKIE}=forged`, `${OWNER_COOKIE}=`]) {
      const res = await request.get("/sync", { headers: { cookie } });
      expect(res.status()).toBe(404);
      expect(await res.text()).not.toContain(SHELL);
    }
  });

  test("the desk never links to the room", async ({ request }) => {
    const res = await request.get("/");
    expect(res.status()).toBe(200);
    expect(await res.text()).not.toMatch(/href="\/sync/);
  });

  test("the owner gets the shell", async ({ request }) => {
    const value = cookieValue();
    test.skip(!value, "OWNER_SECRET is not set for this run");
    const res = await request.get("/sync", { headers: { cookie: `${OWNER_COOKIE}=${value}` } });
    expect(res.status()).toBe(200);
    expect(res.headers()["cache-control"]).toContain("no-store");
    expect(await res.text()).toContain(SHELL);
  });
});
