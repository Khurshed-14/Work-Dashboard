import { useEffect, useRef } from "react";

/**
 * Observes every `[data-reveal]` descendant of the returned container and
 * reveals it the first time it enters the viewport. Newly rendered items
 * (filters, tab changes, async results) are picked up automatically.
 */
export function useScrollRevealGroup<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const showAll = () => {
      root
        .querySelectorAll<HTMLElement>("[data-reveal]")
        .forEach((element) => element.classList.add("is-visible"));
    };

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      showAll();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.06, rootMargin: "0px 0px -20px 0px" }
    );

    const observe = (element: Element) => {
      if (!(element instanceof HTMLElement)) return;
      if (!element.hasAttribute("data-reveal")) return;
      if (element.classList.contains("is-visible")) return;
      observer.observe(element);
    };

    root.querySelectorAll("[data-reveal]").forEach(observe);

    const mutationObserver = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof HTMLElement)) continue;
          if (node.hasAttribute("data-reveal")) observe(node);
          node.querySelectorAll("[data-reveal]").forEach(observe);
        }
      }
    });

    mutationObserver.observe(root, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, []);

  return ref;
}
