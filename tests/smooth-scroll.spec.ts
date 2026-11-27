import { expect, test, type Page } from "./fixtures";

async function openHome(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-site-ready", "true");
  await page.evaluate(() => document.fonts.ready);
  await page.mouse.move(720, 450);
}

// Records the scroll position on every frame until the wheel animation ends.
async function sampleWheel(page: Page, delta: number) {
  const start = await page.evaluate(() => window.scrollY);
  await page.mouse.wheel(0, delta);
  const samples = await page.evaluate(async () => {
    const values: { y: number; running: boolean }[] = [];
    const started = performance.now();
    do {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      values.push({
        y: window.scrollY,
        running: document.documentElement.dataset.wheelScroll === "running",
      });
    } while (
      performance.now() - started < 2500 &&
      (values.length < 8 || values.at(-1)!.running)
    );
    return values;
  });
  return { start, samples };
}

test("mouse-wheel scrolling glides over several frames to the target", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openHome(page);
  const { start, samples } = await sampleWheel(page, 600);
  const end = samples.at(-1)!;
  expect(samples.some(({ running }) => running)).toBe(true);
  expect(end.running).toBe(false);
  expect(Math.abs(end.y - (start + 600))).toBeLessThanOrEqual(2);
  const between = samples.filter(
    ({ y }) => y > start + 5 && y < start + 595,
  ).length;
  expect(between).toBeGreaterThan(5);
});

test("reduced motion keeps the browser's own wheel scrolling", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  const { start, samples } = await sampleWheel(page, 600);
  expect(samples.some(({ running }) => running)).toBe(false);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(start + 100);
});

test("the site's reduced-motion setting also turns smoothing off", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    localStorage.setItem(
      "kodu-accessibility-v1",
      JSON.stringify({ reduceMotion: true }),
    );
  });
  await openHome(page);
  const { samples } = await sampleWheel(page, 600);
  expect(samples.some(({ running }) => running)).toBe(false);
});

test("the booking dialog keeps the page behind it still while open and after closing", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openHome(page);
  // Click after the hero entrance: Playwright would otherwise re-scroll the
  // still-animating button into view and move the page itself.
  await expect(page.locator(".hero-section")).toHaveAttribute(
    "data-hero-motion",
    "ready",
  );
  const before = await page.evaluate(() => window.scrollY);
  await page.locator(".hero-actions .pill-button").click();
  const booking = page.locator("dialog.booking-dialog");
  await expect(booking).toHaveCSS("opacity", "1");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  const { samples } = await sampleWheel(page, 600);
  expect(samples.some(({ running }) => running)).toBe(false);
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
  await page.keyboard.press("Escape");
  await expect(booking).not.toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});
