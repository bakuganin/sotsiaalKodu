import { expect, test, type Page } from "./fixtures";

const blocks = [
  ["social-rehabilitation", "Социальная реабилитация", 9],
  ["work-rehabilitation", "Трудовая реабилитация", 8],
  ["paid-services", "Платные услуги", 6],
  ["health-services", "Услуги здравоохранения", 3],
] as const;

const rehabilitationTeam = [
  "Услуги физиотерапевта",
  "Услуги эрготерапевта",
  "Услуги социального работника",
  "Услуги специального педагога",
  "Услуги логопеда",
  "Услуги творческого терапевта",
  "Услуги психолога",
  "Услуги консультанта по опыту",
  "Услуги врача",
];

const items = (page: Page, id: string) =>
  page.locator(`article#${id} .services-list .accordion-item`);

test("the services page has four blocks with their specialist lists", async ({
  page,
}) => {
  await page.goto("/services/");
  await expect(page.locator("article.services-detail")).toHaveCount(4);
  for (const [id, title, count] of blocks) {
    await expect(
      page.locator(`article#${id}`).getByRole("heading", { level: 2 }),
    ).toHaveText(title);
    await expect(items(page, id)).toHaveCount(count);
  }
  await expect(
    page.locator("article#social-rehabilitation .accordion-title"),
  ).toHaveText(rehabilitationTeam);
  // Vocational rehabilitation has the same team without the creative therapist.
  await expect(
    page.locator("article#work-rehabilitation .accordion-title"),
  ).toHaveText(
    rehabilitationTeam.filter(
      (title) => title !== "Услуги творческого терапевта",
    ),
  );
});

test("a specialist title opens and closes its description", async ({
  page,
}) => {
  await page.goto("/services/");
  const article = page.locator("article#social-rehabilitation");
  const trigger = article.getByRole("button", {
    name: "Услуги эрготерапевта",
  });
  // Collapsed panels keep their text in the DOM, so check the panel state.
  const panel = article
    .locator(".accordion-item")
    .filter({
      has: page.getByRole("button", { name: "Услуги эрготерапевта" }),
    })
    .locator(".accordion-panel");
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toHaveAttribute("aria-hidden", "true");
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "true");
  await expect(panel).toHaveAttribute("aria-hidden", "false");
  await expect(
    panel.getByText("Эрготерапевт помогает справляться"),
  ).toBeVisible();
  await trigger.click();
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toHaveAttribute("aria-hidden", "true");
});

test("home cards, menu and booking offer the same four services", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".services-grid > a")).toHaveCount(4);
  for (const [id] of blocks) {
    await expect(
      page.locator(`.services-grid a[href="#/services/${id}"]`),
    ).toHaveCount(1);
    await expect(
      page.locator(`#services-mega-menu a[href="/services/#${id}"]`),
    ).toHaveCount(1);
  }
  await page
    .locator(".hero-actions")
    .getByRole("button", { name: "Записаться на приём" })
    .click();
  const booking = page.locator("dialog.booking-dialog");
  await expect(booking).toBeVisible();
  await expect(booking.getByRole("radio")).toHaveCount(4);
  for (const [, title] of blocks) {
    await expect(
      booking.getByRole("radio", { name: title, exact: true }),
    ).toBeVisible();
  }
});

test.describe("Estonian", () => {
  test.use({ siteLocale: "et" });

  test("booking buttons say Broneeri aeg and the blocks use Estonian names", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page
        .locator(".hero-actions")
        .getByRole("button", { name: "Broneeri aeg" }),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      "Lepi kokku kohtumine",
    );
    await page.goto("/services/");
    await expect(
      page
        .locator("article.services-detail")
        .getByRole("heading", { level: 2 }),
    ).toHaveText([
      "Sotsiaalne rehabilitatsioon",
      "Tööalane rehabilitatsioon",
      "Tasulised teenused",
      "Tervishoiuteenused",
    ]);
    await expect(
      page.locator("article#social-rehabilitation .accordion-title").first(),
    ).toHaveText("Füsioterapeudi teenus");
  });
});
