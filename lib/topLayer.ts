"use client";

let cachedCanTransitionDisplay: boolean | null = null;

/**
 * Lazy runtime DOM probe for discrete `display` transition support.
 * Guards against Firefox 129+ bug 1882408 where CSS.supports("overlay", "auto")
 * or transition-behavior may report support even when `display` does not animate discretely.
 */
export function canTransitionDisplay(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return false;
  }
  if (cachedCanTransitionDisplay !== null) {
    return cachedCanTransitionDisplay;
  }
  if (!document.body) {
    return false;
  }

  const probe = document.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.setProperty("position", "fixed");
  probe.style.setProperty("top", "-9999px");
  probe.style.setProperty("left", "-9999px");
  probe.style.setProperty("width", "1px");
  probe.style.setProperty("height", "1px");
  probe.style.setProperty("pointer-events", "none");
  probe.style.setProperty("visibility", "hidden");
  probe.style.setProperty("display", "block");
  probe.style.setProperty("transition", "display 1s allow-discrete", "important");

  document.body.appendChild(probe);
  void window.getComputedStyle(probe).display;
  probe.style.setProperty("display", "none");
  const computedDisplay = window.getComputedStyle(probe).display;
  probe.remove();

  cachedCanTransitionDisplay = computedDisplay === "block";
  return cachedCanTransitionDisplay;
}

/**
 * Returns true when the browser reliably supports native top-layer exit transitions
 * via `overlay: auto` + discrete `display` transitions.
 */
export function supportsTopLayerExit(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const supportsOverlay = Boolean(window.CSS?.supports?.("overlay", "auto"));
  return supportsOverlay && canTransitionDisplay();
}

/**
 * Waits for running CSS/Web animations inside a dialog (e.g. during native top-layer exit
 * before an intercepted route unmounts or a controlled panel clears its children).
 */
export async function waitForTopLayerAnimations(
  dialog: HTMLDialogElement | null,
  timeoutMs = 450
): Promise<void> {
  if (!dialog || typeof window === "undefined") {
    return;
  }
  const animations = dialog.getAnimations({ subtree: true });
  if (animations.length === 0) {
    return;
  }
  await Promise.race([
    Promise.allSettled(animations.map((animation) => animation.finished)),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, timeoutMs);
    }),
  ]);
}

/**
 * Closes a modal `<dialog>` cleanly with exit animation support across all engines:
 * - Native top-layer engines call `dialog.close()` immediately and animate via `overlay` + `allow-discrete`.
 * - Fallback engines toggle `[data-closing]`, await active subtree animations (capped at 450ms),
 *   and close once finished (or immediately when reduced-motion produces zero animations).
 */
export async function closeTopLayerDialog(
  dialog: HTMLDialogElement | null
): Promise<void> {
  if (!dialog || !dialog.open) {
    return;
  }

  if (!supportsTopLayerExit()) {
    dialog.setAttribute("data-closing", "");
    void dialog.offsetHeight;
    const animations = dialog.getAnimations({ subtree: true });
    if (animations.length > 0) {
      await Promise.race([
        Promise.allSettled(animations.map((animation) => animation.finished)),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 450);
        }),
      ]);
    }
    if (dialog.hasAttribute("data-closing")) {
      dialog.removeAttribute("data-closing");
      if (dialog.open) {
        dialog.close();
      }
    }
    return;
  }

  dialog.removeAttribute("data-closing");
  dialog.close();
}

/**
 * Checks whether a pointer/mouse event occurred strictly outside the sheet panel bounds,
 * supporting Safari light-dismiss (`pointerdown` + `pointerup`) without closing on inner drags.
 */
export function isPointerOutsideRect(
  e:
    | PointerEvent
    | MouseEvent
    | { clientX: number; clientY: number; detail?: number },
  panelEl: HTMLElement | null
): boolean {
  if (!panelEl) {
    return false;
  }
  if (
    typeof e.detail === "number" &&
    e.detail === 0 &&
    e.clientX === 0 &&
    e.clientY === 0
  ) {
    return false;
  }
  const rect = panelEl.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return false;
  }
  return (
    e.clientX < rect.left ||
    e.clientX > rect.right ||
    e.clientY < rect.top ||
    e.clientY > rect.bottom
  );
}

function findScrollableAncestorWithin(
  target: EventTarget | null,
  boundary: HTMLElement,
  deltaY: number
): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    const canScroll =
      (overflowY === "auto" || overflowY === "scroll") &&
      node.scrollHeight > node.clientHeight + 1;
    if (canScroll) {
      const atTop = node.scrollTop <= 0;
      const atBottom =
        node.scrollTop + node.clientHeight >= node.scrollHeight - 1;
      if ((deltaY < 0 && !atTop) || (deltaY > 0 && !atBottom)) {
        return node;
      }
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Safari progressive enhancement to prevent wheel/touchmove scroll-chaining over
 * modal backdrops and non-scrollable sheet regions without modifying `body` or `html` overflow.
 */
export function attachBackdropScrollGuard(
  dialog: HTMLDialogElement,
  bodySelector = "[data-sheet-body]"
): () => void {
  let touchStartY = 0;

  const handleWheel = (event: WheelEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    const bodyEl = target?.closest(bodySelector) as HTMLElement | null;

    if (!bodyEl || !dialog.contains(bodyEl)) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }

    if (
      findScrollableAncestorWithin(event.target, bodyEl, event.deltaY) !== null
    ) {
      return;
    }

    const canScroll = bodyEl.scrollHeight > bodyEl.clientHeight + 1;
    if (!canScroll) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }

    const atTop = bodyEl.scrollTop <= 0;
    const atBottom =
      bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1;
    if ((event.deltaY < 0 && atTop) || (event.deltaY > 0 && atBottom)) {
      if (event.cancelable) {
        event.preventDefault();
      }
    }
  };

  const handleTouchStart = (event: TouchEvent) => {
    if (event.touches.length === 1) {
      touchStartY = event.touches[0].clientY;
    }
  };

  const handleTouchMove = (event: TouchEvent) => {
    if (event.touches.length > 1) {
      return;
    }
    const currentY = event.touches[0]?.clientY ?? touchStartY;
    // Finger moving down (currentY > touchStartY) tries to scroll content UP (toward top)
    const scrollDirection = touchStartY - currentY;
    const target = event.target instanceof Element ? event.target : null;
    const bodyEl = target?.closest(bodySelector) as HTMLElement | null;

    if (!bodyEl || !dialog.contains(bodyEl)) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }

    if (
      findScrollableAncestorWithin(event.target, bodyEl, scrollDirection) !==
      null
    ) {
      return;
    }

    const canScroll = bodyEl.scrollHeight > bodyEl.clientHeight + 1;
    if (!canScroll) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }

    const atTop = bodyEl.scrollTop <= 0;
    const atBottom =
      bodyEl.scrollTop + bodyEl.clientHeight >= bodyEl.scrollHeight - 1;

    if (
      (scrollDirection < 0 && atTop) ||
      (scrollDirection > 0 && atBottom)
    ) {
      if (event.cancelable) {
        event.preventDefault();
      }
    }
  };

  dialog.addEventListener("wheel", handleWheel, { passive: false });
  dialog.addEventListener("touchstart", handleTouchStart, { passive: true });
  dialog.addEventListener("touchmove", handleTouchMove, { passive: false });

  return () => {
    dialog.removeEventListener("wheel", handleWheel);
    dialog.removeEventListener("touchstart", handleTouchStart);
    dialog.removeEventListener("touchmove", handleTouchMove);
  };
}
