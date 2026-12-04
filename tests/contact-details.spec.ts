import { expect, test } from "./fixtures";

// On 04.12.2026 the owner asked for the phone number and the email to fit on
// one line in the contacts row of the home page; the working hours do too.
test("contacts row keeps the phone, email and hours on one line", async ({
  page,
}) => {
  await page.goto("/#contact");
  await page.evaluate(() => document.fonts.ready);
  const values = page.locator(
    "#contact .contact-details :is(.contact-item strong, .contact-hours p)",
  );
  await expect(values).toHaveCount(3);
  for (const width of [1708, 1354, 1251, 1021, 761]) {
    await page.setViewportSize({ width, height: 900 });
    for (const value of await values.all()) {
      const layout = await value.evaluate((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        const tops = [...range.getClientRects()].map((rect) =>
          Math.round(rect.top),
        );
        const cell = node.closest(".contact-item, .contact-address")!;
        return {
          lines: new Set(tops).size,
          overflow:
            node.getBoundingClientRect().right -
            cell.getBoundingClientRect().right,
        };
      });
      const label = `${await value.textContent()} at ${width}px`;
      expect(layout.lines, label).toBe(1);
      expect(layout.overflow, label).toBeLessThanOrEqual(0.5);
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
  }
});
