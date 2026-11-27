import { useEffect } from "react";

// Wheel deltas in lines (Firefox) are converted like Lenis does: 100 px per 6 lines.
const LINE_HEIGHT = 100 / 6;
// Exponential damping: about 10% of the remaining distance per 60 Hz frame.
const DAMPING = 6;

const prefersLessMotion = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches ||
  document.documentElement.dataset.a11yReduceMotion === "true";

// Dialogs and the mobile menu lock the page; their own scrolling stays native.
const pageLocked = () =>
  document.body.style.overflow === "hidden" ||
  document.body.classList.contains("menu-open") ||
  document.querySelector("dialog[open]") !== null;

function nestedScrollTakesOver(target: EventTarget | null, deltaY: number) {
  for (
    let element = target instanceof Element ? target : null;
    element &&
    element !== document.body &&
    element !== document.documentElement;
    element = element.parentElement
  ) {
    if (element.scrollHeight <= element.clientHeight + 1) continue;
    if (!/(auto|scroll|overlay)/.test(getComputedStyle(element).overflowY))
      continue;
    const atEdge =
      deltaY < 0
        ? element.scrollTop <= 0
        : element.scrollTop + element.clientHeight >= element.scrollHeight - 1;
    if (!atEdge) return true;
  }
  return false;
}

/**
 * Smooths mouse-wheel page scrolling. Keyboard, touch, scrollbar, links and
 * reduced-motion preferences keep the browser's native scrolling.
 */
export default function useSmoothScroll() {
  useEffect(() => {
    const root = document.documentElement;
    let frame = 0;
    let current = 0;
    let target = 0;
    let previousTime = 0;
    let written = 0;

    const stop = () => {
      if (!frame) return;
      cancelAnimationFrame(frame);
      frame = 0;
      delete root.dataset.wheelScroll;
    };

    const step = (time: number) => {
      const elapsed = Math.min(0.05, Math.max(0, (time - previousTime) / 1000));
      previousTime = time;
      current += (target - current) * (1 - Math.exp(-DAMPING * elapsed));
      if (Math.abs(target - current) < 0.5) current = target;
      window.scrollTo({ top: current, behavior: "instant" });
      written = window.scrollY;
      if (current === target) {
        frame = 0;
        delete root.dataset.wheelScroll;
      } else frame = requestAnimationFrame(step);
    };

    const onWheel = (event: WheelEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.shiftKey ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY) ||
        prefersLessMotion() ||
        pageLocked() ||
        nestedScrollTakesOver(event.target, event.deltaY)
      ) {
        stop();
        return;
      }
      event.preventDefault();
      const scale =
        event.deltaMode === 1
          ? LINE_HEIGHT
          : event.deltaMode === 2
            ? window.innerHeight
            : 1;
      const limit = Math.max(0, root.scrollHeight - window.innerHeight);
      if (!frame) {
        current = target = written = window.scrollY;
        previousTime = performance.now();
      }
      target = Math.min(limit, Math.max(0, target + event.deltaY * scale));
      if (!frame) {
        root.dataset.wheelScroll = "running";
        frame = requestAnimationFrame(step);
      }
    };

    // Any other scroll source (scrollbar, keys, anchor links) takes over at once.
    const onScroll = () => {
      if (frame && Math.abs(window.scrollY - written) > 2) stop();
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointerdown", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      stop();
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointerdown", stop);
      window.removeEventListener("keydown", stop);
    };
  }, []);
}
