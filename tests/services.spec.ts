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

test("Kohtumised lists the service topics and books a meeting", async ({
  page,
}) => {
  await page.goto("/");
  const meetings = page.locator("#events");
  // The original statement stays; the topics and actions come after it.
  await expect(meetings.getByRole("heading", { level: 2 })).toContainText(
    "Мы помогаем",
  );
  const topics = meetings.getByRole("list", { name: "Темы встреч" });
  await expect(topics.getByRole("link")).toHaveText(
    blocks.map(([, title]) => title),
  );
  await expect(topics.locator(".meeting-topic-icon svg")).toHaveCount(4);
  for (const [id, title] of blocks) {
    await expect(
      topics.getByRole("link", { name: title, exact: true }),
    ).toHaveAttribute("href", `/services/#${id}`);
  }
  await expect(
    meetings.getByRole("link", { name: "Познакомиться с командой" }),
  ).toHaveAttribute("href", "/team/");
  // The three situation cards stay below as their own block.
  await expect(page.locator(".support-situation")).toHaveCount(3);
  await meetings.getByRole("button", { name: "Записаться на приём" }).click();
  await expect(page.locator("dialog.booking-dialog")).toBeVisible();
});

test("the accessibility button stays in its screen corner over the booking form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const launcher = page.locator(".a11y-launcher");
  const before = await launcher.boundingBox();
  await page.locator(".hero-actions .pill-button").click();
  const booking = page.locator("dialog.booking-dialog");
  await expect(booking).toBeVisible();
  // The launcher moves into the modal to stay usable, but keeps its place.
  await expect(booking.locator(".a11y-launcher")).toHaveCount(1);
  const inside = await booking.locator(".a11y-launcher").boundingBox();
  expect(Math.abs(inside!.x - before!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(inside!.y - before!.y)).toBeLessThanOrEqual(1);
  const dialogBox = await booking.boundingBox();
  expect(inside!.x + inside!.width).toBeLessThan(dialogBox!.x);
});

test("the contact block puts the secondary button to the right of booking", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/services/");
  const buttons = page.locator(".detail-contact-buttons > button");
  await expect(buttons).toHaveCount(2);
  const [booking, write] = await buttons.evaluateAll((items) =>
    items.map((item) => item.getBoundingClientRect().toJSON()),
  );
  expect(Math.abs(write.top - booking.top)).toBeLessThanOrEqual(1);
  expect(write.left).toBeGreaterThan(booking.right);
  await expect(buttons.nth(1)).toHaveText("Написать нам");
});

test("services keep their picture in view while the list scrolls", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/services/");
  const article = page.locator("article#social-rehabilitation");
  const visual = article.locator(".services-detail-visual");
  await expect(visual).toHaveCSS("position", "sticky");
  await article.evaluate((element) =>
    window.scrollTo({
      top: element.getBoundingClientRect().top + window.scrollY + 500,
      behavior: "instant",
    }),
  );
  const box = await visual.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(110);
  expect(box!.y).toBeLessThanOrEqual(130);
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
