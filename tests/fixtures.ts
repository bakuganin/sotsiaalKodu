import { test as base } from "@playwright/test";

export * from "@playwright/test";

type SiteOptions = {
  preloader: "seen" | "first-visit";
  siteLocale: "et" | "ru" | "en" | "default";
};

// Feature suites start after the loading screen, as on a second page load in
// the same tab. The loader suites exercise a real first visit instead.
export const test = base.extend<SiteOptions>({
  preloader: ["seen", { option: true }],
  siteLocale: ["ru", { option: true }],
  context: async ({ context, preloader, siteLocale }, use) => {
    if (siteLocale !== "default") {
      await context.addInitScript((locale) => {
        try {
          localStorage.setItem("sotsiaal-language", locale);
        } catch {
          /* Storage may be unavailable in dedicated fallback tests. */
        }
      }, siteLocale);
    }
    if (preloader === "seen") {
      await context.addInitScript(() => {
        try {
          sessionStorage.setItem("sotsiaal-preloader-seen", "1");
        } catch {
          // Storage failure scenarios provide their own fallback assertions.
        }
      });
    }
    // Booking requests never leave the test run: the email endpoint is
    // answered locally. Tests that need a failure override it per page.
    await context.route(/\/api\/booking\/?$/, (route) =>
      route.fulfill({ status: 200, json: { ok: true } }),
    );
    await use(context);
  },
});
