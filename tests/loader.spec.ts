import { expect, test, type Page } from "./fixtures";

// Since 03.12.2026 the loading screen is the brand mark (no wordmark) filling
// with colour; when the page has loaded, the mark fades and a curtain opens
// from the middle. It shows once per tab. The page entrances start behind the
// opening curtain (see "first visit" in site-motion.spec.ts).

type LoaderSnapshot = {
  state: string | undefined;
  at: number;
  reason?: string;
};

type LoaderTrace = {
  states: LoaderSnapshot[];
  loadAt: number | null;
  revealEvents: LoaderSnapshot[];
  readyEvents: LoaderSnapshot[];
};

type LoaderFrame = {
  state: string;
  level: number;
  left: number;
  right: number;
  mark: number;
};

declare global {
  interface Window {
    __loaderTrace: LoaderTrace;
    __loaderFrames: LoaderFrame[];
  }
}

const seenKey = "sotsiaal-preloader-seen";
const overlay = (page: Page) => page.locator("#site-preloader");
const documentRoot = (page: Page) => page.locator("html");

async function recordLifecycle(page: Page) {
  await page.addInitScript(() => {
    const trace: LoaderTrace = {
      states: [],
      loadAt: null,
      revealEvents: [],
      readyEvents: [],
    };
    window.__loaderTrace = trace;
    const snapshot = (): LoaderSnapshot => ({
      state: document.documentElement?.dataset.loaderState,
      at: performance.now(),
    });
    const recordState = () => {
      const current = snapshot();
      if (current.state && trace.states.at(-1)?.state !== current.state)
        trace.states.push(current);
    };
    new MutationObserver(recordState).observe(document, {
      attributes: true,
      attributeFilter: ["data-loader-state"],
      childList: true,
      subtree: true,
    });
    window.addEventListener("load", () => {
      trace.loadAt = performance.now();
    });
    window.addEventListener("site:reveal", (event) => {
      recordState();
      trace.revealEvents.push({
        ...snapshot(),
        reason: (event as CustomEvent).detail?.reason,
      });
    });
    window.addEventListener("site:ready", (event) => {
      recordState();
      trace.readyEvents.push({
        ...snapshot(),
        reason: (event as CustomEvent).detail?.reason,
      });
    });
    recordState();
  });
}

const lifecycle = (page: Page) => page.evaluate(() => window.__loaderTrace);

// Samples the fill level, both curtain halves and the mark on every frame from
// the first one, so a late page.evaluate cannot miss the loading phase.
async function recordFrames(page: Page) {
  await page.addInitScript(() => {
    const samples: LoaderFrame[] = [];
    window.__loaderFrames = samples;
    const tick = () => {
      const root = document.documentElement;
      const level = document.querySelector(".loader-level");
      const left = document.querySelector(".loader-curtain-left");
      const right = document.querySelector(".loader-curtain-right");
      const mark = document.querySelector(".loader-mark");
      if (root && level && left && right && mark)
        samples.push({
          state: root.dataset.loaderState ?? "",
          level: new DOMMatrixReadOnly(getComputedStyle(level).transform).f,
          left: left.getBoundingClientRect().right,
          right: right.getBoundingClientRect().left,
          mark: Number(getComputedStyle(mark).opacity),
        });
      if (root?.dataset.loaderState !== "ready") requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// main.tsx also announces readiness ("immediate") when no loader is shown.
const loaderReadyEvents = (trace: LoaderTrace) =>
  trace.readyEvents.filter(({ reason }) => reason !== "immediate");

async function expectUsable(page: Page, timeout = 5000) {
  await expect(documentRoot(page)).toHaveAttribute("data-site-ready", "true", {
    timeout,
  });
  await expect(documentRoot(page)).toHaveAttribute(
    "data-loader-state",
    "ready",
  );
  await expect(overlay(page)).toHaveCount(0);
  await expect(page.locator("#root")).toBeVisible();
  await expect(page.locator("#root")).toHaveJSProperty("inert", false);
  const trace = await lifecycle(page);
  expect(loaderReadyEvents(trace)).toHaveLength(1);
  expect(trace.readyEvents.every(({ state }) => state === "ready")).toBe(true);
  return trace;
}

// An eager image holds window.load without preventing React or DOMContentLoaded.
async function holdWindowLoad(page: Page) {
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/__preloader_load_probe__", async (route) => {
    await held;
    await route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
    });
  });
  await page.route(/\/(?:\?.*)?(?:#.*)?$/, async (route) => {
    if (route.request().resourceType() !== "document") {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "</body>",
      '<img src="/__preloader_load_probe__" alt="" width="1" height="1" hidden loading="eager" /></body>',
    );
    await route.fulfill({ response, body });
  });
  return release;
}

test.describe("loading screen", () => {
  test.use({ preloader: "first-visit", reducedMotion: "no-preference" });

  test("the brand mark fills while loading, then the curtain opens from the middle", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await recordLifecycle(page);
    await recordFrames(page);
    await page.goto("/", { waitUntil: "commit" });
    await expect(overlay(page)).toBeVisible();
    await expect(overlay(page)).toHaveAttribute("role", "status");
    await expect(overlay(page)).toHaveAttribute("aria-label", "Sotsiaal Kodu");
    // Only the mark: no "Sotsiaal Kodu" wordmark or any other text.
    await expect(overlay(page).locator("svg.loader-mark")).toBeVisible();
    await expect(overlay(page)).toHaveText("");
    await expect(documentRoot(page)).toHaveAttribute("data-site-ready", "false");

    await expect(documentRoot(page)).toHaveAttribute(
      "data-loader-state",
      "ready",
      { timeout: 9000 },
    );
    const frames = await page.evaluate(() => window.__loaderFrames);
    const width = 1280;
    const loading = frames.filter(({ state }) => state === "loading");
    const leaving = frames.filter(({ state }) => state === "leaving");
    expect(loading.length).toBeGreaterThan(5);
    // Closed while loading: the halves meet in the middle.
    expect(
      loading.every(
        ({ left, right }) => left >= width / 2 && right <= width / 2,
      ),
    ).toBe(true);
    // The colour rises inside the mark (a smaller offset is a higher level).
    expect(loading.at(-1)!.level).toBeLessThan(loading[0].level - 30);
    expect(leaving.length).toBeGreaterThan(5);
    expect(Math.min(...leaving.map(({ left }) => left))).toBeLessThan(
      width * 0.05,
    );
    expect(Math.max(...leaving.map(({ right }) => right))).toBeGreaterThan(
      width * 0.95,
    );
    expect(Math.min(...leaving.map(({ mark }) => mark))).toBeLessThan(0.1);

    const trace = await expectUsable(page);
    expect(trace.states.map(({ state }) => state)).toEqual([
      "loading",
      "leaving",
      "ready",
    ]);
    // Entrances are released once, as the mark fades and just before the
    // curtain starts to open (200 ms after leaving begins).
    expect(trace.revealEvents).toHaveLength(1);
    expect(trace.revealEvents[0].state).toBe("leaving");
    const leavingAt = trace.states[1].at;
    expect(trace.revealEvents[0].at - leavingAt).toBeGreaterThanOrEqual(190);
    expect(trace.revealEvents[0].at - leavingAt).toBeLessThan(600);
    expect(leavingAt).toBeGreaterThanOrEqual(trace.loadAt!);
    expect(trace.readyEvents[0].at - leavingAt).toBeGreaterThanOrEqual(1000);
    expect(trace.readyEvents[0].at - leavingAt).toBeLessThan(1600);
  });

  test("shows once per tab while the page loads, then unlocks the site", async ({
    page,
  }) => {
    await page.goto("/");
    const html = documentRoot(page);
    await expect(overlay(page)).toBeVisible();
    await expect(html).toHaveAttribute("data-site-ready", "false");
    await expect(page.locator(".a11y-launcher")).toBeHidden();
    await expect(page.locator("#root")).toHaveJSProperty("inert", true);

    await expect(html).toHaveAttribute("data-loader-state", "ready", {
      timeout: 9000,
    });
    await expect(html).toHaveAttribute("data-site-ready", "true");
    await expect(overlay(page)).toHaveCount(0);
    await expect(page.locator("#root")).toHaveJSProperty("inert", false);
    await page.locator(".hero-actions .pill-button").click();
    await expect(page.locator("dialog.booking-dialog")).toBeVisible();

    await page.reload();
    await expect(html).toHaveAttribute("data-loader-state", "ready");
    await expect(overlay(page)).toHaveCount(0);
  });

  test("the development notice and prototype label are gone", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute(
      "data-loader-state",
      "ready",
      { timeout: 9000 },
    );
    await expect(page.locator("dialog.development-notice")).toHaveCount(0);
    await expect(page.locator(".meadow-disclosure")).toHaveText(
      "Code&Design by Tarkva.ee",
    );
  });

  test("a hung window.load releases the page by eight seconds and cannot complete twice", async ({
    page,
  }) => {
    await recordLifecycle(page);
    const release = await holdWindowLoad(page);
    try {
      await page.goto("/?loader=1", { waitUntil: "domcontentloaded" });
      await expect(documentRoot(page)).toHaveAttribute(
        "data-loader-state",
        "loading",
      );
      await page.waitForFunction(() => performance.now() >= 6700);
      await expect(documentRoot(page)).toHaveAttribute(
        "data-loader-state",
        "loading",
      );
      expect((await lifecycle(page)).loadAt).toBeNull();
      const trace = await expectUsable(page, 2500);
      const loading = trace.states.find(({ state }) => state === "loading")!;
      const leaving = trace.states.find(({ state }) => state === "leaving")!;
      // The curtain is part of the eight-second ceiling (8000 - 1050 ms).
      expect(leaving.at - loading.at).toBeGreaterThanOrEqual(6800);
      expect(trace.readyEvents[0].at - loading.at).toBeLessThan(8500);
      expect(trace.loadAt).toBeNull();
      release();
      await page.waitForLoadState("load");
      await page.waitForTimeout(200);
      expect(loaderReadyEvents(await lifecycle(page))).toHaveLength(1);
    } finally {
      release();
    }
  });

  test("a direct service URL opens its modal only after the curtain and still supports booking", async ({
    page,
  }) => {
    await recordLifecycle(page);
    const release = await holdWindowLoad(page);
    const detail = page.locator(".content-dialog");
    try {
      await page.goto("/?loader=1#/services/health-services", {
        waitUntil: "domcontentloaded",
      });
      await expect(detail).toBeAttached();
      await page.waitForTimeout(200);
      await expect(documentRoot(page)).toHaveAttribute(
        "data-loader-state",
        "loading",
      );
      await expect(detail).toHaveJSProperty("open", false);
      release();
      await expect(documentRoot(page)).toHaveAttribute(
        "data-loader-state",
        "leaving",
      );
      await expect(detail).toHaveJSProperty("open", false);
      await expect(page.locator("dialog:modal")).toHaveCount(0);
      await expect(documentRoot(page)).toHaveAttribute(
        "data-site-ready",
        "true",
      );
      await expect(detail).toBeVisible();
      await expect(
        detail.getByRole("heading", {
          name: "Услуги здравоохранения",
          exact: true,
        }),
      ).toBeVisible();
      await detail
        .getByRole("button", { name: "Записаться на приём", exact: true })
        .click();
      const booking = page.locator(".booking-dialog");
      await expect(booking).toBeVisible();
      await expect(
        booking.getByRole("radio", {
          name: "Услуги здравоохранения",
          exact: true,
        }),
      ).toBeChecked();
      await page.keyboard.press("Escape");
      await expect(booking).not.toBeVisible();
      await expectUsable(page);
    } finally {
      release();
    }
  });
});

test.describe("loading screen with reduced motion", () => {
  test.use({ preloader: "first-visit", reducedMotion: "reduce" });

  test("uses the still, full mark and releases the page quickly", async ({
    page,
  }) => {
    const started = Date.now();
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute(
      "data-loader-state",
      "ready",
      { timeout: 9000 },
    );
    expect(Date.now() - started).toBeLessThan(4000);
    await expect(overlay(page)).toHaveCount(0);
  });

  test("first visit, session reload and explicit query overrides", async ({
    page,
  }) => {
    await recordLifecycle(page);
    await page.goto("/");
    let trace = await expectUsable(page);
    expect(trace.states.map(({ state }) => state)).toEqual([
      "loading",
      "leaving",
      "ready",
    ]);
    expect(
      await page.evaluate((key) => sessionStorage.getItem(key), seenKey),
    ).toBe("1");

    await page.reload();
    trace = await expectUsable(page);
    expect(trace.states.some(({ state }) => state === "loading")).toBe(false);

    await page.goto("/?loader=1");
    trace = await expectUsable(page);
    expect(trace.states.some(({ state }) => state === "loading")).toBe(true);

    await page.evaluate((key) => sessionStorage.removeItem(key), seenKey);
    await page.goto("/?loader=0");
    trace = await expectUsable(page);
    expect(trace.states.some(({ state }) => state === "loading")).toBe(false);
    expect(
      await page.evaluate((key) => sessionStorage.getItem(key), seenKey),
    ).toBe(null);
    await page.goto("/");
    trace = await expectUsable(page);
    expect(trace.states.some(({ state }) => state === "loading")).toBe(true);
  });

  test("storage read and write failures still leave the website usable", async ({
    context,
  }) => {
    for (const method of ["getItem", "setItem"] as const) {
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      try {
        await recordLifecycle(page);
        await page.addInitScript((method) => {
          const original = Storage.prototype[method];
          Object.defineProperty(Storage.prototype, method, {
            configurable: true,
            value(key: string, ...values: string[]) {
              if (key === "sotsiaal-preloader-seen")
                throw new DOMException(
                  "Storage is unavailable",
                  "SecurityError",
                );
              return Reflect.apply(original, this, [key, ...values]);
            },
          });
        }, method);
        await page.goto("/");
        let trace = await expectUsable(page);
        expect(trace.states.some(({ state }) => state === "loading")).toBe(
          true,
        );
        await page.reload();
        trace = await expectUsable(page);
        expect(trace.states.some(({ state }) => state === "loading")).toBe(
          true,
        );
        expect(errors).toEqual([]);
      } finally {
        await page.close();
      }
    }
  });
});
