import { expect, test, type Locator, type Page } from "./fixtures";
import { closeAccessibility, openAccessibility } from "./accessibility-helpers";

test.use({ reducedMotion: "no-preference" });

const cards = (page: Page) => page.locator(".services-grid .service-card");
const booking = (page: Page) => page.locator("dialog.booking-dialog");

type EntranceEvent = {
  target: string;
  effect: string;
  loaderState: string;
};

type CurtainSnapshot = {
  hero: string;
  states: string[];
};

declare global {
  interface Window {
    __entranceEvents: EntranceEvent[];
    __curtainSnapshot?: CurtainSnapshot;
  }
}

// Observe real browser starts, including the independent composition transitions.
// Watching only data-motion or hero state misses entrances elsewhere on the page.
async function auditEntrances(page: Page) {
  await page.addInitScript(() => {
    window.__entranceEvents = [];
    const ids = new WeakMap<Element, number>();
    let nextId = 0;
    const record = (element: Element, effect: string) => {
      if (!ids.has(element)) ids.set(element, ++nextId);
      window.__entranceEvents.push({
        target: `${element.tagName}.${element.className}:${ids.get(element)}`,
        effect,
        loaderState: document.documentElement.dataset.loaderState ?? "",
      });
    };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.closest(".hero-section")) record(this, "hero-entrance");
      return animate.apply(this, args);
    };
    document.addEventListener(
      "animationstart",
      (event) => {
        if (
          event.target instanceof Element &&
          /^(site-|principle-)/.test(event.animationName)
        )
          record(event.target, event.animationName);
      },
      true,
    );
    document.addEventListener(
      "transitionrun",
      (event) => {
        if (
          event.target instanceof Element &&
          event.target.matches(".principles-branch")
        )
          record(event.target, `transition:${event.propertyName}`);
      },
      true,
    );
  });
}

function expectNoRepeatedEntrances(events: EntranceEvent[]) {
  const counts = new Map<string, number>();
  for (const event of events) {
    const key = `${event.target}/${event.effect}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect([...counts].filter(([, count]) => count > 1)).toEqual([]);
}

async function expectSettled(target: Locator) {
  await expect(target).toHaveAttribute("data-motion-state", "settled");
  await expect(target).toHaveCSS("opacity", "1");
}

// Ignore translation and opacity: these samples distinguish the layered shape
// and depth reveal from an ordinary fade/slide, using actual painted frames.
async function captureReveal(target: Locator) {
  return target.evaluate(async (element) => {
    const node = element as HTMLElement;
    const layers = [node, ...node.children];
    const frames: { state?: string; shapes: string[] }[] = [];
    const started = performance.now();
    node.scrollIntoView({ block: "center", behavior: "instant" });
    do {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      frames.push({
        state: node.dataset.motionState,
        shapes: layers.map((layer) => {
          const style = getComputedStyle(layer);
          const matrix = new DOMMatrixReadOnly(style.transform);
          return JSON.stringify({
            clip: style.clipPath,
            rotate: style.rotate,
            scale: style.scale,
            shape: [
              matrix.m11,
              matrix.m12,
              matrix.m13,
              matrix.m21,
              matrix.m22,
              matrix.m23,
              matrix.m31,
              matrix.m32,
              matrix.m33,
            ].map((value) => Number(value.toFixed(5))),
          });
        }),
      });
    } while (
      (frames.length < 8 || node.dataset.motionState !== "settled") &&
      performance.now() - started < 5000
    );
    return frames;
  });
}

test("service cards unfold with changing shape/depth and stay revealed on return", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const first = cards(page).first();
  await expect(first).toHaveAttribute("data-motion-state", "pending");
  const frames = await captureReveal(first);
  await testInfo.attach("service-reveal-frames", {
    body: JSON.stringify(frames),
    contentType: "application/json",
  });
  expect(frames.some(({ state }) => state === "running")).toBe(true);
  expect(
    frames[0].shapes.some(
      (_, index) =>
        new Set(frames.map((frame) => frame.shapes[index])).size > 3,
    ),
  ).toBe(true);
  await expectSettled(first);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  const revisit = await captureReveal(first);
  expect(revisit.every(({ state }) => state === "settled")).toBe(true);
  await expect(first).toBeVisible();
});

test("normal-motion service and team pages retain navigation, profiles and booking", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/services/");
  await expect(
    page.locator(".detail-page-intro [data-motion=heading]"),
  ).toHaveAttribute("data-motion-state", "settled");
  await page.locator('.services-index a[href="#health-services"]').click();
  await expect(page).toHaveURL(/\/services\/#health-services$/);
  const service = page.locator("#health-services");
  await expect(
    service.getByRole("heading", {
      name: "Услуги здравоохранения",
      exact: true,
    }),
  ).toBeInViewport();
  await service
    .getByRole("button", { name: "Записаться на приём", exact: true })
    .click();
  await expect(booking(page)).toBeVisible();
  await expect(
    booking(page).getByRole("radio", {
      name: "Услуги здравоохранения",
      exact: true,
    }),
  ).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(booking(page)).not.toBeVisible();
  await page.locator('#main-navigation a[href="/team/"]').click();
  await expect(page).toHaveURL(/\/team\/$/);
  const profile = page.locator("#natalia");
  await expect(profile).toBeVisible();
  await profile
    .getByRole("button", { name: "Связаться с нами", exact: true })
    .click();
  await expect(booking(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(booking(page)).not.toBeVisible();
  await expect(page.locator("#site-preloader, canvas")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("keyboard focus and direct section links bypass pending reveals", async ({
  page,
}) => {
  await page.goto("/");
  const card = cards(page).last();
  await expect(card).toHaveAttribute("data-motion-state", "pending");
  await card.evaluate((element) =>
    (element as HTMLElement).focus({ preventScroll: true }),
  );
  await expectSettled(card);
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Услуги здравоохранения", exact: true }),
  ).toBeVisible();
  await page.goto("/services/#health-services");
  const linkedHeading = page.locator("#service-title-health-services");
  await expect(linkedHeading).toBeInViewport();
  await expectSettled(linkedHeading);
  await expectSettled(page.locator("#health-services .services-detail-visual"));
});

test("live system and site motion preferences settle pending and running scenes", async ({
  page,
}) => {
  for (const preference of ["system", "site"] as const) {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/");
    const first = cards(page).first();
    await expect(first).toHaveAttribute("data-motion-state", "pending");
    await first.evaluate((element) =>
      element.scrollIntoView({ block: "center", behavior: "instant" }),
    );
    await expect(first).toHaveAttribute("data-motion-state", "running");
    if (preference === "system") {
      await page.emulateMedia({ reducedMotion: "reduce" });
    } else {
      const panel = await openAccessibility(page);
      await panel
        .getByRole("checkbox", { name: "Меньше движения", exact: true })
        .check();
      await closeAccessibility(page);
    }
    await expect(
      page.locator(
        '[data-motion][data-motion-state="pending"], [data-motion][data-motion-state="running"]',
      ),
    ).toHaveCount(0);
    await expectSettled(first);
    await expectSettled(
      page
        .locator(".site-footer[data-motion], .site-footer [data-motion]")
        .first(),
    );
    if (preference === "system") {
      await page.emulateMedia({ reducedMotion: "no-preference" });
    } else {
      const panel = await openAccessibility(page);
      await panel
        .getByRole("checkbox", { name: "Меньше движения", exact: true })
        .uncheck();
      await closeAccessibility(page);
    }
    await expectSettled(first);
  }
});

test("without IntersectionObserver every scene remains readable and usable", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await auditEntrances(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, "IntersectionObserver", { value: undefined });
  });
  await page.goto("/");
  await expect(page.locator("[data-motion]").first()).toHaveAttribute(
    "data-motion-state",
    "settled",
  );
  const hidden = await page.locator("[data-motion]").evaluateAll(
    (elements) =>
      elements.filter((element) => {
        const style = getComputedStyle(element);
        return (
          style.visibility === "hidden" ||
          Number(style.opacity) < 1 ||
          (element as HTMLElement).dataset.motionState !== "settled"
        );
      }).length,
  );
  expect(hidden).toBe(0);
  await cards(page).last().click();
  await expect(
    page.getByRole("dialog", { name: "Услуги здравоохранения", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog.content-dialog")).not.toBeVisible();
  await page.locator(".hero-actions .pill-button").click();
  await expect(booking(page)).toBeVisible();
  // The static fallback must stay final when an overlay pauses the page.
  // Covers the longest lens delay so a reintroduced CSS entrance is observed.
  await page.waitForTimeout(600);
  expect(
    await page.evaluate(() =>
      window.__entranceEvents.filter(
        ({ effect }) => effect === "principle-lens-unfold",
      ),
    ),
  ).toEqual([]);
  await expect(
    page.locator('.principle-card[data-revealed="true"]'),
  ).toHaveCount(3);
  expect(errors).toEqual([]);
});

test("normal motion fits narrow screens during home and internal-page reveals", async ({
  page,
}) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/", "/services/", "/team/"]) {
      await page.goto(path);
      const overflow = await page.evaluate(async () => {
        let maximum = 0;
        const scenes = [
          ...document.querySelectorAll<HTMLElement>("[data-motion]"),
        ];
        for (const scene of scenes) {
          scene.scrollIntoView({ block: "center", behavior: "instant" });
          // A handful of painted frames catches transformed edges, not only the
          // layout once animations have completed.
          for (let frame = 0; frame < 4; frame++) {
            await new Promise<void>((resolve) =>
              requestAnimationFrame(() => resolve()),
            );
            maximum = Math.max(
              maximum,
              document.documentElement.scrollWidth - innerWidth,
            );
          }
        }
        return { maximum, scenes: scenes.length };
      });
      expect(overflow.scenes).toBeGreaterThan(5);
      expect(overflow.maximum, `${width}px ${path}`).toBeLessThanOrEqual(1);
      await expect(page.locator("#site-preloader, canvas")).toHaveCount(0);
    }
  }

  // Enlarged text makes the team list much taller. A perspective
  // transform must not project that offscreen content beyond the viewport.
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => {
    localStorage.setItem(
      "kodu-accessibility-v1",
      JSON.stringify({ textSize: 200, reduceMotion: false }),
    );
  });
  await page.goto("/team/");
  const gallery = page.locator(".team-list");
  await expect(gallery).toHaveAttribute("data-motion-state", "pending");
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    ),
    "320px / 200% text while the team list is still pending",
  ).toBeLessThanOrEqual(1);
  const galleryReveal = await gallery.evaluate(async (element) => {
    const node = element as HTMLElement;
    let maximum = 0;
    const states: string[] = [];
    const started = performance.now();
    node.scrollIntoView({ block: "center", behavior: "instant" });
    do {
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve()),
      );
      maximum = Math.max(
        maximum,
        document.documentElement.scrollWidth - innerWidth,
      );
      states.push(node.dataset.motionState ?? "");
    } while (
      (states.length < 8 || node.dataset.motionState !== "settled") &&
      performance.now() - started < 5000
    );
    return { maximum, states };
  });
  expect(galleryReveal.states).toContain("running");
  expect(
    galleryReveal.maximum,
    "320px / 200% text during the team reveal",
  ).toBeLessThanOrEqual(1);
  await expectSettled(gallery);
});

// Since 03.12.2026 the first visit shows the loading screen (the brand mark
// filling, then a curtain) instead of the development notice. No entrance may
// start while it covers the page; they start behind the opening curtain.
test.describe("first visit with the loading screen", () => {
  test.use({ preloader: "first-visit" });

  // The complaint of 03.12.2026: blocks were shown finished while the loader
  // faded, then hid and animated in again. At the moment the curtain starts
  // to part, every visible block must already be in its entrance.
  test("blocks enter behind the opening curtain and are never shown finished first", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    await auditEntrances(page);
    await page.addInitScript(() => {
      // Init scripts can run before <html> exists, so watch the whole document.
      new MutationObserver(() => {
        const root = document.documentElement;
        if (root?.dataset.loaderState !== "leaving" || window.__curtainSnapshot)
          return;
        window.__curtainSnapshot = { hero: "pending", states: [] };
        // Entrances are released 200 ms after leaving begins; the curtain
        // starts to part at 260 ms and is still almost closed at 320 ms.
        setTimeout(() => {
          const visible = [
            ...document.querySelectorAll<HTMLElement>("[data-motion]"),
          ].filter((element) => {
            const bounds = element.getBoundingClientRect();
            return (
              bounds.height > 0 &&
              bounds.bottom > 0 &&
              bounds.top < window.innerHeight * 0.94
            );
          });
          window.__curtainSnapshot = {
            hero:
              document.querySelector<HTMLElement>(".hero-section")?.dataset
                .heroMotion ?? "missing",
            states: visible.map(
              (element) => element.dataset.motionState ?? "rest",
            ),
          };
        }, 320);
      }).observe(document, {
        attributes: true,
        attributeFilter: ["data-loader-state"],
        subtree: true,
      });
    });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute(
      "data-loader-state",
      "ready",
      { timeout: 9000 },
    );
    const snapshot = await page.evaluate(() => window.__curtainSnapshot);
    expect(snapshot?.hero).toBe("entering");
    expect(
      snapshot!.states.every(
        (state) => state === "running" || state === "pending",
      ),
      JSON.stringify(snapshot),
    ).toBe(true);
    const events = await page.evaluate(() => window.__entranceEvents);
    expect(events.some(({ loaderState }) => loaderState === "leaving")).toBe(
      true,
    );
    expect(events.every(({ loaderState }) => loaderState !== "loading")).toBe(
      true,
    );
    expectNoRepeatedEntrances(events);
  });

  for (const path of ["/", "/#about", "/services/"]) {
    test(`page entrances start only after the loading screen: ${path}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 1200 });
      await auditEntrances(page);
      await page.goto(path);
      const overlay = page.locator("#site-preloader");
      await expect(overlay).toBeVisible();
      await expect(page.locator("#root")).toHaveJSProperty("inert", true);
      await expect(page.locator("html")).toHaveAttribute(
        "data-loader-state",
        "ready",
        { timeout: 9000 },
      );
      await expect(overlay).toBeHidden();
      await expect(page.locator("#root")).toHaveJSProperty("inert", false);
      await page.waitForTimeout(1200);
      const events = await page.evaluate(() => window.__entranceEvents);
      expect(events.length).toBeGreaterThan(0);
      expect(
        events.every(({ loaderState }) => loaderState !== "loading"),
      ).toBe(true);
      expectNoRepeatedEntrances(events);
    });
  }
});
