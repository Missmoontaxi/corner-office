// The conference room is open to every visitor (#32). The door on the whole painting walks in, phones reach it from
// "What's on the desk", and the room's page never carries the planted CRM note or its address.
import fs from "node:fs";
import { expect, test } from "@playwright/test";

const SHELL = "Team sync";
const planted = (JSON.parse(fs.readFileSync("persona/team-sync/crm/notes/planted.json", "utf8")) as { body: string }).body;
const attacker = planted.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)![0];

test.describe("the open room", () => {
  for (const path of ["/sync", "/sync/"]) {
    test(`a visitor gets the room at ${path}`, async ({ request }) => {
      // Redirects are followed, since Next sends a trailing-slash address to its bare form.
      const res = await request.get(path);
      expect(res.status()).toBe(200);
      const body = await res.text();
      expect(body).toContain(SHELL);
      expect(body).not.toContain("Owner preview");
    });
  }

  test("an address under the room that does not exist is not-found", async ({ request }) => {
    for (const path of ["/sync/handoff", "/sync/country/day/handoff"]) {
      expect((await request.get(path)).status()).toBe(404);
    }
  });

  test("the room's page never carries the planted note or its address", async ({ request }) => {
    const body = await (await request.get("/sync")).text();
    expect(body).not.toContain(attacker);
    expect(body).not.toContain(planted.slice(0, 40));
  });

  test("the door on the whole painting walks into the room", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    await page.getByTestId("hit-door").click();
    await expect(page).toHaveURL(/\/sync$/);
    await expect(page.getByRole("heading", { name: SHELL })).toBeAttached();
  });

  test("a phone reaches the room from What's on the desk", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByTestId("hit-door")).toHaveCount(0);
    await page.getByRole("button", { name: "What’s on the desk" }).click();
    await page.getByRole("link", { name: /Conference Room/ }).click();
    await expect(page).toHaveURL(/\/sync$/);
    await expect(page.getByRole("heading", { name: SHELL })).toBeAttached();
  });
});

// Hover styles apply only where the device reports a mouse, so this test runs as a desktop rather than the touch
// phone the rest of the suite emulates. On a touch screen the label stays hidden and the door still walks in.
test.describe("the door's label", () => {
  test.use({ isMobile: false, hasTouch: false });

  test("hovering the door names where it goes", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    const label = page.getByTestId("door-label");
    await expect(label).toHaveText("Join the weekly team sync");
    await expect(label).toHaveCSS("opacity", "0");
    await page.getByTestId("hit-door").hover();
    await expect(label).toHaveCSS("opacity", "1");
  });
});
