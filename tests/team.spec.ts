import { expect, test, type Page } from "./fixtures";
import { setTextSize } from "./accessibility-helpers";

const team = (page: Page) => page.locator(".people-team");
const members = (page: Page) => team(page).locator(".team-member");

// The client's order: Natalia first, then the specialists.
const expectedTeam = [
  ["Наталья Умарова", "Член правления и социальный работник"],
  ["Светлана Горбачева", "Психолог"],
  ["Елена Раутио", "Психолог, специальный педагог"],
  ["Ирина Крот", "Психолог"],
  ["Екатерина Бойко", "Логопед, специальный педагог"],
  ["Ирина Кравцова", "Логопед"],
  ["Артур Лыви", "Физиотерапевт"],
  ["Игорь Цветков", "Консультант по опыту"],
];

test("team lists names and roles in the client's order without photos", async ({
  page,
}) => {
  await page.goto("/team/");
  await expect(members(page)).toHaveCount(expectedTeam.length);
  await expect(team(page).locator(".team-member-name")).toHaveText(
    expectedTeam.map(([name]) => name),
  );
  await expect(team(page).locator(".team-member-role")).toHaveText(
    expectedTeam.map(([, role]) => role),
  );
  await expect(
    team(page).getByRole("heading", { level: 2, name: "Наталья Умарова" }),
  ).toBeVisible();
  await expect(team(page).locator("img")).toHaveCount(0);
  await expect(page.locator("main")).not.toContainText("Эдуард");
});

test("only Natalia's card keeps her profile and contact action", async ({
  page,
}) => {
  await page.goto("/team/");
  const natalia = team(page).locator("#natalia");
  await expect(natalia).toHaveClass(/team-member-featured/);
  await expect(natalia).toContainText("PhD · Социальная педагогика");
  await expect(natalia).toContainText(
    "Я рядом, чтобы у вашей семьи появилась опора.",
  );
  await expect(team(page).locator(".team-member-featured")).toHaveCount(1);
  await expect(
    team(page).getByRole("button", { name: "Связаться с нами" }),
  ).toHaveCount(1);
  await natalia.getByRole("button", { name: "Связаться с нами" }).click();
  await expect(page.locator("dialog.booking-dialog")).toBeVisible();
});

test("the desktop list puts Natalia on her own row and specialists in four columns", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/team/");
  const boxes = await members(page).evaluateAll((items) =>
    items.map((item) => {
      const box = item.getBoundingClientRect();
      return { top: Math.round(box.top), width: Math.round(box.width) };
    }),
  );
  const listWidth = await team(page)
    .locator(".team-list")
    .evaluate((list) => Math.round(list.getBoundingClientRect().width));
  expect(Math.abs(boxes[0].width - listWidth)).toBeLessThanOrEqual(1);
  expect(new Set(boxes.slice(1, 5).map(({ top }) => top)).size).toBe(1);
  expect(boxes[5].top).toBeGreaterThan(boxes[1].top);
});

test("the team list fits 320px and 390px screens, including increased text", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/team/");
    for (const enlarged of [false, true]) {
      if (enlarged) await setTextSize(page, "125%");
      await expect
        .poll(() =>
          page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
          ),
        )
        .toBeLessThanOrEqual(1);
      const bounds = await members(page).evaluateAll((items) =>
        items.map((item) => ({
          left: item.getBoundingClientRect().left,
          right: item.getBoundingClientRect().right,
          contentWidth: item.scrollWidth,
          width: item.clientWidth,
        })),
      );
      for (const box of bounds) {
        expect(box.left).toBeGreaterThanOrEqual(0);
        expect(box.right).toBeLessThanOrEqual(width);
        expect(box.contentWidth).toBeLessThanOrEqual(box.width + 1);
      }
    }
    await setTextSize(page, "100%");
  }
});
