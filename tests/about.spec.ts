import { expect, test } from "./fixtures";

// "Meist" was made stricter for the official review on 03.12.2026: verifiable
// facts that lead to their pages instead of slogans and decorative artwork.
test("Meist shows company facts that lead to their pages", async ({ page }) => {
  await page.goto("/#about");
  const about = page.locator("#about");
  await expect(
    about.getByRole("heading", { level: 2, name: "Sotsiaalsete Teenuste Kodu" }),
  ).toBeVisible();
  // The only picture is the glass rings above the label, returned on 03.12.2026.
  await expect(about.locator("img")).toHaveCount(1);
  await expect(about.locator("img.section-mark")).toHaveAttribute(
    "src",
    /section-icons\/support\.webp$/,
  );
  await expect(about.locator(".about-fact")).toHaveCount(4);
  await expect(about.getByRole("link", { name: /4 направления/ })).toHaveAttribute(
    "href",
    "/services/",
  );
  await expect(about.getByRole("link", { name: /8 специалистов/ })).toHaveAttribute(
    "href",
    "/team/",
  );
  await expect(
    about.getByRole("link", { name: /Пн-Пт 9:00-17:00/ }),
  ).toHaveAttribute("href", "/contact/");
  await expect(
    about.getByRole("link", { name: /Реквизиты компании/ }),
  ).toHaveAttribute("href", "/company/");

  await about.getByRole("button", { name: /Запись на приём/ }).click();
  await expect(page.locator("dialog.booking-dialog")).toBeVisible();
});

test.describe("in Estonian", () => {
  test.use({ siteLocale: "et" });

  test("Meist facts and working hours are translated", async ({ page }) => {
    await page.goto("/#about");
    const about = page.locator("#about");
    await expect(about.getByRole("heading", { level: 2 })).toHaveText(
      "Sotsiaalsete Teenuste Kodu",
    );
    await expect(about).toContainText("8 spetsialisti");
    await expect(about).toContainText("E-R 9.00-17.00");
    await expect(about).not.toContainText(/[А-Яа-яЁё]/);
    await expect(page.locator(".meadow-contacts")).toContainText(
      "E-R 9.00-17.00",
    );
  });
});

test("working hours are listed on the contact page", async ({ page }) => {
  await page.goto("/contact/");
  const hours = page.locator("#contact-hours");
  await expect(hours).toContainText("Часы работы");
  await expect(hours).toContainText("Пн-Пт 9:00-17:00");
});
