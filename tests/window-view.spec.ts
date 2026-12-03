// The Country and City window view (issue #22, draft). The City image lies exactly over the Country one, the
// choice is remembered in a browser cookie, and nothing spills past the screen at phone or desktop sizes. The
// switch sits top right on every screen (Paula, Wed 12/2), and the three dock buttons fit on the narrowest phone.
import { expect, test } from "@playwright/test";

const shown = (page: import("@playwright/test").Page) =>
  page.getByTestId("city-art").evaluate((el) => Number(getComputedStyle(el).opacity));

for (const [width, height] of [
  [360, 640],
  [375, 548],
  [1280, 720],
] as const) {
  test(`${width}x${height} switches to City and remembers it`, async ({ page, context }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByRole("button", { name: /What.s on the desk/ }).waitFor();
    const header = await page.getByRole("banner").boundingBox();
    const toggle = await page.getByRole("group", { name: "Window view" }).boundingBox();
    expect(toggle!.y + toggle!.height).toBeLessThanOrEqual(header!.y + header!.height);
    expect(toggle!.x + toggle!.width).toBeGreaterThan(width - 40);
    for (const b of await page.getByRole("navigation", { name: "Desk" }).getByRole("button").all()) {
      const box = (await b.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    await page.getByRole("radio", { name: "City" }).check({ force: true });
    await expect.poll(() => shown(page)).toBe(1);

    const scene = page.getByRole("img", { name: /corner office/i });
    await expect(scene).toHaveAttribute("alt", /Manhattan skyline/);
    const city = await page.getByTestId("city-art").boundingBox();
    const base = await scene.boundingBox();
    // Within half a point, since the two images can land a subpixel apart while the browser scales them.
    for (const k of ["x", "y", "width", "height"] as const) expect(city![k]).toBeCloseTo(base![k], 0);

    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "co_view")?.value).toBe("city");

    const sideways = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll("*")].map((e) => e.scrollLeft)]);
    expect(Math.max(...sideways)).toBe(0);

    await page.reload();
    await expect.poll(() => shown(page)).toBe(1);
  });
}

test("?view=country in the address wins over a saved City cookie", async ({ page, context }) => {
  await context.addCookies([{ name: "co_view", value: "city", url: "http://localhost:3100" }]);
  await page.goto("/?view=country");
  await page.getByRole("button", { name: /What.s on the desk/ }).waitFor();
  await expect(page.getByRole("img", { name: /corner office/i })).toHaveAttribute("alt", /Hudson Valley forest/);
  await expect(page.getByTestId("city-art")).toHaveCount(0);
});
