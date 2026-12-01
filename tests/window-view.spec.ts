// The Country and City window view (issue #22, draft). The City image lies exactly over the Country one, the
// choice is remembered in a browser cookie, and nothing spills past the screen at phone or desktop sizes.
import { expect, test } from "@playwright/test";

const shown = (page: import("@playwright/test").Page) =>
  page.getByTestId("city-art").evaluate((el) => Number(getComputedStyle(el).opacity));

for (const [width, height, where] of [
  [360, 640, "list"],
  [375, 548, "list"],
  [1280, 720, "header"],
] as const) {
  test(`${width}x${height} switches to City and remembers it`, async ({ page, context }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByRole("button", { name: /What.s on the desk/ }).waitFor();
    if (where === "list") await page.getByRole("button", { name: /What.s on the desk/ }).click();
    await page.getByRole("radio", { name: "City" }).check({ force: true });
    await expect.poll(() => shown(page)).toBe(1);

    const scene = page.getByRole("img", { name: /corner office/i });
    await expect(scene).toHaveAttribute("alt", /Manhattan skyline/);
    const city = await page.getByTestId("city-art").boundingBox();
    const base = await scene.boundingBox();
    expect(city).toEqual(base);

    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "co_view")?.value).toBe("city");

    if (where === "list") await page.keyboard.press("Escape");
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
