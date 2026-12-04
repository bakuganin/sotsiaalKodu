import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "./fixtures";
import { setTextSize } from "./accessibility-helpers";

const pages = [
  ["company", "Информация о компании"],
  ["privacy", "Политика конфиденциальности"],
  ["cookies", "Cookies и данные браузера"],
  ["terms", "Условия использования"],
  ["service-terms", "Условия оказания услуг"],
  ["complaints", "Порядок рассмотрения жалоб"],
] as const;

for (const [path, title] of pages) {
  test(`${path} supports direct visits, reload, mobile and enlarged text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(`/${path}/`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page).toHaveTitle(`${title} — Sotsiaal Kodu`);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(
      page
        .getByRole("navigation", { name: "Информация и документы" })
        .getByRole("link", { name: title, exact: true }),
    ).toHaveAttribute("aria-current", "page");
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
      ).toBeLessThanOrEqual(1);
    }
    await setTextSize(page, "200%");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(1);
    const audit = await new AxeBuilder({ page })
      .include("main")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(audit.violations).toEqual([]);
  });
}

test("footer documents navigate as pages and old privacy bookmarks still work", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.getByRole("navigation", { name: "Правовая информация" });
  for (const [path, title] of pages) {
    await footer.getByRole("link", { name: title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${path}/$`));
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/service-terms\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/complaints\/$/);
  await page.goto("/team/#/privacy");
  await expect(page).toHaveURL(/\/privacy\/$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Политика конфиденциальности",
  );
  await page.goto("/cookies/");
  await page.locator('main a[href="/privacy/#privacy-providers"]').click();
  await expect(page).toHaveURL(/\/privacy\/#privacy-providers$/);
  await expect(page.locator("#privacy-providers")).toBeInViewport();
});

// The two service documents were added on 03.12.2026, following the set of
// documents Promelauks publishes; officials read them in Estonian.
test.describe("service documents in Estonian", () => {
  test.use({ siteLocale: "et" });
  for (const [path, title] of [
    ["service-terms", "Teenuse osutamise tingimused"],
    ["complaints", "Kaebuste lahendamise kord"],
  ] as const) {
    test(`${path} is fully translated`, async ({ page }) => {
      await page.goto(`/${path}/`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(page.locator(".legal-content")).not.toContainText(
        /[А-Яа-яЁё]/,
      );
      await expect(
        page
          .getByRole("navigation", { name: "Õiguslik teave" })
          .getByRole("link", { name: title, exact: true }),
      ).toHaveAttribute("href", `/${path}/`);
    });
  }
});

test("complaints procedure lists the authorities with working contacts", async ({
  page,
}) => {
  await page.goto("/complaints/");
  const authorities = page.locator("#complaints-institutions");
  for (const email of [
    "info@sotsiaalkindlustusamet.ee",
    "info@tootukassa.ee",
    "info@tervisekassa.ee",
    "info@terviseamet.ee",
  ])
    await expect(
      authorities.getByRole("link", { name: email }),
    ).toHaveAttribute("href", `mailto:${email}`);
  await expect(page.locator("#complaints-written")).toContainText(
    "10 рабочих дней",
  );
});

test("company details match the extract without exposing personal identification codes", async ({
  page,
}) => {
  await page.goto("/company/");
  const content = page.locator(".legal-content");
  for (const value of [
    "Sotsiaalsete Teenuste Kodu OÜ",
    "17591732",
    "04.09.2026",
    "Tuleviku tn 7",
    "2 500 €",
    "Natalia Umarova",
    "Eduard East",
    "natalia.umarova@gmail.com",
  ]) {
    await expect(content).toContainText(value);
  }
  expect(await content.textContent()).not.toMatch(/\b\d{11}\b/);
  await expect(
    content.getByRole("link", { name: /эстонским бизнес-регистром/ }),
  ).toHaveAttribute("href", /ariregister\.rik\.ee.*17591732/);
  await expect(content).toContainText("не означает, что по нему ведётся приём");
});

test("browser storage disclosure matches the app and does not add tracking", async ({
  page,
  context,
}) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).hostname));
  await page.goto("/cookies/");
  await expect(page.locator(".legal-content")).toContainText(
    "kodu-accessibility-v1",
  );
  await expect(page.locator(".legal-content")).toContainText(
    "sotsiaal-preloader-seen",
  );
  expect(await context.cookies()).toEqual([]);
  const storage = await page.evaluate(() => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
  }));
  await expect(page.locator(".legal-content")).toContainText(
    "sotsiaal-language",
  );
  expect(storage.local.sort()).toEqual([
    "kodu-accessibility-v1",
    "sotsiaal-language",
  ]);
  expect(storage.session).toEqual(["sotsiaal-preloader-seen"]);
  expect([...hosts]).toEqual(["127.0.0.1"]);
});

test("booking privacy opens separately and preserves the entered fields", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-09-24T10:00:00Z"));
  await page.goto("/");
  await page.locator(".hero-actions .pill-button").click();
  const dialog = page.locator("dialog.booking-dialog");
  await dialog.getByRole("radio").first().check();
  await dialog.getByRole("button", { name: "Продолжить" }).click();
  await dialog.locator(".booking-day:not([disabled])").first().click();
  await dialog.locator(".booking-time-value").first().click();
  await dialog.getByRole("button", { name: "Продолжить" }).click();
  await dialog.getByLabel("Ваше имя").fill("Анна");
  const popupPromise = page.waitForEvent("popup");
  await dialog
    .getByRole("link", { name: /Политика конфиденциальности/ })
    .click();
  const popup = await popupPromise;
  await expect(popup).toHaveURL(/\/privacy\/$/);
  await expect(popup.getByRole("heading", { level: 1 })).toHaveText(
    "Политика конфиденциальности",
  );
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Ваше имя")).toHaveValue("Анна");
  await popup.close();
});
