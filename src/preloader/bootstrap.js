// Inlined in the document head by Vite: independent of the application bundle.
// The brand mark fills with colour while the page loads; then the mark fades,
// the curtain opens and the page entrances start behind it (design/PRELOADER.md).
(() => {
  const root = document.documentElement;
  const startedAt = performance.now();
  const MAXIMUM_MS = 8000;
  // The mark is about 70% full after one second (loader-fill in preloader.css).
  const MINIMUM_MS = 1000;
  // Last stretch of the fill, the fade of the mark and the curtain (260 ms
  // delay + 760 ms in preloader.css).
  const LEAVE_MS = 1050;
  // Entrances start as the mark begins to fade, 60 ms before the curtain moves
  // (its 260 ms delay in preloader.css): late enough to be seen, early enough
  // that no block is visible finished through the opening.
  const REVEAL_MS = 200;
  const REDUCED_MS = 150;
  const REDUCED_LEAVE_MS = 160;
  const SEEN_KEY = "sotsiaal-preloader-seen";
  let phase = "initial";
  let loaded = document.readyState === "complete";
  let domReady = document.readyState !== "loading";
  let reduced = false;
  let revealed = false;
  let shownAt;
  let minimumTimer;
  let leaveTimer;
  let revealTimer;
  let timeoutLeaveTimer;
  let maximumTimer;
  let motionQuery;

  const content = () => document.getElementById("root");
  const elapsed = () => performance.now() - startedAt;

  // Page entrances start as the curtain begins to open, behind it, so no block
  // is ever seen finished first and then animated again.
  function reveal(reason) {
    if (revealed) return;
    revealed = true;
    window.dispatchEvent(new CustomEvent("site:reveal", { detail: { reason } }));
  }

  function finish(reason) {
    if (phase === "ready") return;
    phase = "ready";
    [
      minimumTimer,
      leaveTimer,
      revealTimer,
      timeoutLeaveTimer,
      maximumTimer,
    ].forEach(clearTimeout);
    window.removeEventListener("load", onLoad);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    motionQuery?.removeEventListener("change", onMotionChange);
    root.dataset.loaderState = "ready";
    root.dataset.siteReady = "true";
    const app = content();
    if (app) {
      app.inert = false;
      app.removeAttribute("aria-hidden");
    }
    // Once it has gone, the page keeps no trace of the loading screen.
    document.getElementById("site-preloader")?.remove();
    reveal(reason);
    window.dispatchEvent(new CustomEvent("site:ready", { detail: { reason } }));
  }

  function leave(reason) {
    if (phase === "ready" || phase === "leaving") return;
    phase = "leaving";
    root.dataset.loaderState = "leaving";
    // Without the curtain (reduced motion) there is nothing to wait for.
    if (reduced) reveal(reason);
    else revealTimer = window.setTimeout(() => reveal(reason), REVEAL_MS);
    // The document is visible behind the curtain, but remains inert until ready.
    leaveTimer = window.setTimeout(
      () => finish(reason),
      Math.max(
        0,
        Math.min(reduced ? REDUCED_LEAVE_MS : LEAVE_MS, MAXIMUM_MS - elapsed()),
      ),
    );
  }

  function checkLoaded() {
    if (phase !== "loading" || !loaded || !domReady) return;
    window.clearTimeout(minimumTimer);
    // The minimum counts from the first painted frame, when the fill starts.
    const shown = shownAt === undefined ? 0 : performance.now() - shownAt;
    const remaining = (reduced ? REDUCED_MS : MINIMUM_MS) - shown;
    if (remaining <= 0) leave("loaded");
    else minimumTimer = window.setTimeout(checkLoaded, remaining);
  }

  function onLoad() {
    loaded = true;
    checkLoaded();
  }

  function onDomReady() {
    domReady = true;
    if (phase === "skipped") {
      finish("skipped");
      return;
    }
    if (phase === "ready") return;
    const app = content();
    if (app) {
      app.inert = true;
      app.setAttribute("aria-hidden", "true");
    }
    checkLoaded();
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible" && elapsed() >= MAXIMUM_MS)
      finish("timeout");
  }

  function onMotionChange() {
    reduced = motionQuery.matches || root.dataset.a11yReduceMotion === "true";
    root.dataset.loaderMotion = reduced ? "reduced" : "full";
    checkLoaded();
  }

  try {
    const override = new URLSearchParams(window.location.search).get("loader");
    let seen = false;
    let savedReduced = false;
    try {
      seen = window.sessionStorage.getItem(SEEN_KEY) === "1";
    } catch {
      // Storage can be unavailable; the independent deadline still releases us.
    }
    try {
      savedReduced =
        JSON.parse(window.localStorage.getItem("kodu-accessibility-v1") || "{}")
          .reduceMotion === true;
    } catch {
      // Invalid or unavailable preferences use the operating system setting.
    }
    const show = override === "1" || (override !== "0" && !seen);
    if (show) {
      phase = "loading";
      root.dataset.siteReady = "false";
      root.dataset.loaderState = "loading";
      motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      reduced = motionQuery.matches || savedReduced;
      root.dataset.loaderMotion = reduced ? "reduced" : "full";
      window.requestAnimationFrame(() => {
        shownAt = performance.now();
      });
      // Both deadlines start before loading the React module. The curtain is
      // included in the eight-second ceiling, even when window.load is stuck.
      maximumTimer = window.setTimeout(
        () => finish("timeout"),
        Math.max(0, MAXIMUM_MS - elapsed()),
      );
      timeoutLeaveTimer = window.setTimeout(
        () => leave("timeout"),
        Math.max(0, MAXIMUM_MS - LEAVE_MS - elapsed()),
      );
      window.addEventListener("load", onLoad, { once: true });
      document.addEventListener("visibilitychange", onVisibilityChange);
      motionQuery.addEventListener("change", onMotionChange);
      try {
        window.sessionStorage.setItem(SEEN_KEY, "1");
      } catch {
        // Loading the site never depends on storing the visit marker.
      }
    } else {
      phase = "skipped";
      root.dataset.loaderState = "ready";
      root.dataset.siteReady = "true";
    }

    if (domReady) onDomReady();
    else
      document.addEventListener("DOMContentLoaded", onDomReady, { once: true });

    // A document restored from the back/forward cache must never retain a lock.
    window.addEventListener("pageshow", (event) => {
      if (event.persisted) finish("restored");
    });
  } catch {
    finish("error");
  }
})();
