"use client";

import React, { useCallback, useId, useRef, useState } from "react";
import { triggerHaptic } from "@/lib/haptics";
import { IconXMark } from "./icons";
import { ModalShell, type ModalShellHandle } from "./ModalShell";

export interface BottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  /** Accessible dialog name fallback when `title` is omitted. */
  ariaLabel?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dismissThreshold?: number; // px downward before dismissing
  className?: string;
}

interface PointerSample {
  y: number;
  t: number;
}

const APPLE_DECELERATION_RATE = 0.998;

function projectMomentum(velocityPxPerSec: number): number {
  return (
    ((velocityPxPerSec / 1000) * APPLE_DECELERATION_RATE) /
    (1 - APPLE_DECELERATION_RATE)
  );
}

function rubberband(
  overshoot: number,
  dimension: number,
  constant = 0.55
): number {
  return (
    (overshoot * dimension * constant) /
    (dimension + constant * Math.abs(overshoot))
  );
}

export function BottomSheet({
  isOpen,
  onClose,
  title,
  description,
  ariaLabel,
  children,
  footer,
  dismissThreshold = 80,
  className = "",
}: BottomSheetProps) {
  const modalRef = useRef<ModalShellHandle | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);

  const [translateY, setTranslateY] = useState<number>(0);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // Pointer drag tracking on drag handle & header
  const pointerDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    currentY: number;
    samples: PointerSample[];
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    currentY: 0,
    samples: [],
  });

  // Touch drag fallback when pulling down from top of scroll container
  const touchDragRef = useRef<{
    active: boolean;
    insideBody: boolean;
    startY: number | null;
    currentY: number;
    samples: PointerSample[];
  }>({
    active: false,
    insideBody: false,
    startY: null,
    currentY: 0,
    samples: [],
  });

  const titleId = useId();
  const descId = useId();

  const requestClose = useCallback(() => {
    setIsDragging(false);
    setTranslateY(0);
    void modalRef.current?.close();
  }, []);

  const computeVelocity = (samples: PointerSample[]): number => {
    const now = performance.now();
    const recent = samples.filter((s) => now - s.t <= 120);
    if (recent.length < 2) return 0;
    const first = recent[0];
    const last = recent[recent.length - 1];
    const dt = Math.max(1, last.t - first.t);
    return ((last.y - first.y) / dt) * 1000;
  };

  // Pointer Events (setPointerCapture) on Drag Handle & Sheet Header
  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, select, textarea")) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }

    const now = performance.now();
    pointerDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      currentY: 0,
      samples: [{ y: e.clientY, t: now }],
    };
    setIsDragging(true);
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const state = pointerDragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const now = performance.now();
    const deltaY = e.clientY - state.startY;
    state.samples.push({ y: e.clientY, t: now });
    state.samples = state.samples.filter((s) => now - s.t <= 120);

    if (deltaY < 0) {
      const dimension = modalRef.current?.getPanel()?.clientHeight || 400;
      const resisted = -rubberband(-deltaY, dimension);
      state.currentY = resisted;
      setTranslateY(resisted);
    } else {
      state.currentY = deltaY;
      setTranslateY(deltaY);
    }
  };

  const handleHeaderPointerEnd = (
    e: React.PointerEvent<HTMLElement>,
    cancelled = false
  ) => {
    const state = pointerDragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    const deltaY = state.currentY;
    const velocityPxPerSec = computeVelocity(state.samples);
    const projectedEndpoint = deltaY + projectMomentum(velocityPxPerSec);

    pointerDragRef.current = {
      active: false,
      pointerId: null,
      startY: 0,
      currentY: 0,
      samples: [],
    };
    setIsDragging(false);

    if (
      !cancelled &&
      (deltaY > dismissThreshold ||
        projectedEndpoint > 180 ||
        (velocityPxPerSec > 400 && deltaY > 25))
    ) {
      triggerHaptic("medium");
      requestClose();
    } else {
      if (Math.abs(deltaY) > 6) {
        triggerHaptic("light");
      }
      setTranslateY(0);
    }
  };

  // Touch drag fallback inside scroll body when scrolled to top (scrollTop <= 0)
  const handleBodyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (pointerDragRef.current.active) return;
    if (bodyRef.current && bodyRef.current.scrollTop > 0) return;

    const y = e.touches[0].clientY;
    touchDragRef.current = {
      active: true,
      insideBody: true,
      startY: y,
      currentY: 0,
      samples: [{ y, t: performance.now() }],
    };
  };

  const handleBodyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const state = touchDragRef.current;
    if (!state.active || state.startY === null) return;
    if (bodyRef.current && bodyRef.current.scrollTop > 0) {
      state.active = false;
      setIsDragging(false);
      setTranslateY(0);
      return;
    }

    const y = e.touches[0].clientY;
    const deltaY = y - state.startY;
    if (deltaY <= 0) {
      return;
    }

    setIsDragging(true);
    const now = performance.now();
    state.samples.push({ y, t: now });
    state.samples = state.samples.filter((s) => now - s.t <= 120);
    state.currentY = deltaY;
    setTranslateY(deltaY);
  };

  const handleBodyTouchEnd = () => {
    const state = touchDragRef.current;
    if (!state.active) return;

    const deltaY = state.currentY;
    const velocityPxPerSec = computeVelocity(state.samples);
    const projectedEndpoint = deltaY + projectMomentum(velocityPxPerSec);

    touchDragRef.current = {
      active: false,
      insideBody: false,
      startY: null,
      currentY: 0,
      samples: [],
    };
    setIsDragging(false);

    if (
      deltaY > dismissThreshold ||
      projectedEndpoint > 180 ||
      (velocityPxPerSec > 400 && deltaY > 25)
    ) {
      triggerHaptic("medium");
      requestClose();
    } else if (deltaY > 0) {
      triggerHaptic("light");
      setTranslateY(0);
    }
  };

  const hasHeaderText = Boolean(title || description);

  return (
    <ModalShell
      ref={modalRef}
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={title ? titleId : undefined}
      ariaLabel={!title ? ariaLabel ?? "시트 대화상자" : undefined}
      ariaDescribedBy={description ? descId : undefined}
      dialogClassName="select-none"
      panelClassName={`pst-sheet-tall liquid-glass-elevated border border-[var(--border-control)] shadow-2xl sm:max-w-lg ${className}`}
      panelStyle={
        isDragging || translateY !== 0
          ? { transform: `translate3d(0, ${translateY}px, 0)` }
          : undefined
      }
      panelProps={{
        "data-dragging": isDragging ? "true" : undefined,
      }}
    >
      {/* Pill Drag Handle with Pointer Capture for Mobile Intuitive Affordance */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={(e) => handleHeaderPointerEnd(e, false)}
        onPointerCancel={(e) => handleHeaderPointerEnd(e, true)}
        style={{ touchAction: "none" }}
        className="pst-sheet-header pt-3 pb-1.5 flex justify-center cursor-grab active:cursor-grabbing sm:hidden"
        aria-hidden="true"
      >
        <span className="w-11 h-1.5 rounded-full bg-[var(--border-control)] opacity-75 hover:opacity-100 transition-opacity" />
      </div>

      {/* Sticky Sheet Header (always renders a keyboard-focusable close button) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={(e) => handleHeaderPointerEnd(e, false)}
        onPointerCancel={(e) => handleHeaderPointerEnd(e, true)}
        style={
          hasHeaderText
            ? { borderColor: "var(--separator)", touchAction: "pan-x" }
            : { touchAction: "pan-x" }
        }
        className={
          hasHeaderText
            ? "pst-sheet-header flex items-start justify-between gap-3 px-5 pt-2 sm:pt-4 pb-3.5 border-b cursor-grab active:cursor-grabbing sm:cursor-default"
            : "pst-sheet-header flex items-center justify-end px-4 pt-2 pb-1 sm:px-5 sm:pt-3 cursor-grab active:cursor-grabbing sm:cursor-default"
        }
      >
        {hasHeaderText && (
          <div className="min-w-0">
            {title && (
              <h2
                id={titleId}
                className="text-base font-bold tracking-tight text-base-content break-keep"
              >
                {title}
              </h2>
            )}
            {description && (
              <p
                id={descId}
                className="text-xs font-medium mt-0.5 leading-snug break-keep"
                style={{ color: "var(--label-secondary)" }}
              >
                {description}
              </p>
            )}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            triggerHaptic("light");
            requestClose();
          }}
          aria-label="닫기"
          className="pst-press inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-base-content/75 transition-colors hover:bg-base-content/5 hover:text-base-content cursor-pointer"
        >
          <IconXMark className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Scrollable Sheet Body with overscroll-contain */}
      <div
        ref={bodyRef}
        data-sheet-body=""
        onTouchStart={handleBodyTouchStart}
        onTouchMove={handleBodyTouchMove}
        onTouchEnd={handleBodyTouchEnd}
        onTouchCancel={handleBodyTouchEnd}
        className={
          footer
            ? "pst-sheet-body p-5 select-text"
            : "pst-sheet-body px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] sm:p-5 select-text"
        }
      >
        {children}
      </div>

      {/* Optional Sticky Footer */}
      {footer && (
        <div
          className="pst-sheet-footer border-t px-5 pt-3.5"
          style={{ borderColor: "var(--separator)" }}
        >
          {footer}
        </div>
      )}
    </ModalShell>
  );
}
