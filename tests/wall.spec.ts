// The far wall (Paula, Wed 12/2). Every visit hangs two different pieces, Shuffle the wall swaps both, and a link to a
// piece hangs it in its home frame.
import { expect, test } from "@playwright/test";

const hung = (page: import("@playwright/test").Page) =>
  Promise.all(["frame_large", "frame_small"].map((f) => page.getByTestId(`wall-${f}`).getAttribute("data-piece")));

for (const [width, height] of [
  [375, 667],
  [1280, 720],
] as const) {
  test(`${width}x${height} shuffles both frames from the placard`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await page.getByTestId("wall-frame_large").waitFor();
    const before = await hung(page);
    expect(before[0]).not.toBe(before[1]);

    await page.getByTestId("hit-frame_large").click();
    await page.getByRole("button", { name: "Shuffle the wall" }).click();
    const after = await hung(page);
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    await expect(page.locator("dialog[open]")).toHaveAttribute("aria-label", new RegExp(`a painting by`));
  });
}

test("a link to a piece hangs it in its home frame", async ({ page }) => {
  await page.goto("/office/transfer");
  await expect(page.getByTestId("wall-frame_small")).toHaveAttribute("data-piece", "transfer");
  await expect(page.locator("dialog[open]")).toHaveAttribute("aria-label", /^transfer,/);
});
