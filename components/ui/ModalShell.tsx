"use client";

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import "./sheet-modal.css";
import {
  attachBackdropScrollGuard,
  closeTopLayerDialog,
  isPointerOutsideRect,
  waitForTopLayerAnimations,
} from "@/lib/topLayer";

export interface ModalShellCloseOptions {
  /** Override whether focus returns to the triggering control on close. */
  restoreFocus?: boolean;
  /** Skip exit animations and close synchronously. */
  immediate?: boolean;
}

export interface ModalShellHandle {
  close: (options?: ModalShellCloseOptions) => Promise<void>;
  getDialog: () => HTMLDialogElement | null;
  getPanel: () => HTMLDivElement | null;
}

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  /**
   * Semantic dialog role. Defaults to native `<dialog>` (`dialog`).
   * Pass `"alertdialog"` for error or confirmation dialogs (WCAG ARIA18).
   */
  role?: "dialog" | "alertdialog";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  /** Optional element inside the dialog to receive initial focus on open. */
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  /** Restore focus to the element active before opening (default: true). */
  restoreFocusOnClose?: boolean;
  /** Allow dismissing via Escape key (default: true). */
  closeOnEscape?: boolean;
  /** Allow dismissing via outside backdrop click (default: true). */
  closeOnBackdrop?: boolean;
  /** Scrollable body selector for Safari backdrop scroll chaining guard. */
  bodySelector?: string;
  dialogClassName?: string;
  panelClassName?: string;
  panelStyle?: React.CSSProperties;
  panelProps?: Omit<
    React.HTMLAttributes<HTMLDivElement>,
    "className" | "style"
  > & {
    "data-dragging"?: string;
  };
  children: React.ReactNode;
}

/**
 * Shared native `<dialog>` modal shell backed by `showModal()` and `topLayer` utilities.
 * Provides browser-level top-layer rendering, background inertness, Tab/Shift+Tab trapping,
 * Escape dismissal, backdrop light-dismiss, and explicit focus restoration on close/unmount.
 */
export const ModalShell = forwardRef<ModalShellHandle, ModalShellProps>(
  function ModalShell(
    {
      isOpen,
      onClose,
      role = "dialog",
      ariaLabel,
      ariaLabelledBy,
      ariaDescribedBy,
      initialFocusRef,
      restoreFocusOnClose = true,
      closeOnEscape = true,
      closeOnBackdrop = true,
      bodySelector = "[data-sheet-body]",
      dialogClassName = "",
      panelClassName = "",
      panelStyle,
      panelProps,
      children,
    },
    ref
  ) {
    const dialogRef = useRef<HTMLDialogElement | null>(null);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const prevFocusedRef = useRef<HTMLElement | null>(null);
    const isClosingRef = useRef<boolean>(false);
    const pointerOutsideRef = useRef<boolean>(false);
    const restoreFocusRef = useRef<boolean>(restoreFocusOnClose);
    const onCloseRef = useRef<() => void>(onClose);

    useEffect(() => {
      restoreFocusRef.current = restoreFocusOnClose;
    }, [restoreFocusOnClose]);

    useEffect(() => {
      onCloseRef.current = onClose;
    }, [onClose]);

    const restorePreviousFocus = useCallback((shouldRestore: boolean) => {
      const prevEl = prevFocusedRef.current;
      prevFocusedRef.current = null;
      if (shouldRestore && prevEl && prevEl.isConnected) {
        prevEl.focus({ preventScroll: true });
      }
    }, []);

    const closeModal = useCallback(
      async (options?: ModalShellCloseOptions) => {
        if (isClosingRef.current) return;
        isClosingRef.current = true;

        const shouldRestore = options?.restoreFocus ?? restoreFocusRef.current;
        const dialog = dialogRef.current;

        if (options?.immediate) {
          if (dialog) {
            dialog.removeAttribute("data-closing");
            if (dialog.open) {
              dialog.close();
            }
          }
          restorePreviousFocus(shouldRestore);
          onCloseRef.current();
          return;
        }

        await closeTopLayerDialog(dialog);
        await waitForTopLayerAnimations(dialog, 420);
        restorePreviousFocus(shouldRestore);
        onCloseRef.current();
      },
      [restorePreviousFocus]
    );

    useImperativeHandle(
      ref,
      () => ({
        close: closeModal,
        getDialog: () => dialogRef.current,
        getPanel: () => panelRef.current,
      }),
      [closeModal]
    );

    useEffect(() => {
      const dialog = dialogRef.current;
      if (!dialog) return;

      if (isOpen) {
        isClosingRef.current = false;
        dialog.removeAttribute("data-closing");

        if (
          !prevFocusedRef.current &&
          document.activeElement instanceof HTMLElement &&
          !dialog.contains(document.activeElement)
        ) {
          prevFocusedRef.current = document.activeElement;
        }

        if (!dialog.open) {
          dialog.showModal();
        }

        const targetFocus = initialFocusRef?.current;
        let focusRaf = 0;
        if (targetFocus && dialog.contains(targetFocus)) {
          targetFocus.focus({ preventScroll: true });
        } else if (initialFocusRef) {
          focusRaf = window.requestAnimationFrame(() => {
            if (
              dialog.open &&
              initialFocusRef.current &&
              dialog.contains(initialFocusRef.current)
            ) {
              initialFocusRef.current.focus({ preventScroll: true });
            }
          });
        }

        const detachGuard = attachBackdropScrollGuard(dialog, bodySelector);
        return () => {
          if (focusRaf) {
            window.cancelAnimationFrame(focusRaf);
          }
          detachGuard();
        };
      }

      if (dialog.open && !isClosingRef.current) {
        isClosingRef.current = true;
        void closeTopLayerDialog(dialog).then(() => {
          restorePreviousFocus(restoreFocusRef.current);
        });
      }
    }, [isOpen, bodySelector, initialFocusRef, restorePreviousFocus]);

    useEffect(() => {
      const dialog = dialogRef.current;
      return () => {
        if (dialog?.open) {
          dialog.removeAttribute("data-closing");
          dialog.close();
        }
        restorePreviousFocus(restoreFocusRef.current);
      };
    }, [restorePreviousFocus]);

    const handleDialogKeyDown = useCallback(
      (event: React.KeyboardEvent<HTMLDialogElement>) => {
        if (event.key !== "Tab") return;
        const dialog = dialogRef.current;
        if (!dialog || !dialog.open) return;

        const focusables = Array.from(
          dialog.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => {
          if (el.tabIndex < 0 || el.closest("[inert]")) return false;
          const style = window.getComputedStyle(el);
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            el.getClientRects().length > 0
          );
        });

        if (focusables.length === 0) {
          event.preventDefault();
          return;
        }

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!active || !dialog.contains(active) || active === dialog) {
          event.preventDefault();
          (event.shiftKey ? last : first).focus();
          return;
        }

        if (event.shiftKey && active === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && active === last) {
          event.preventDefault();
          first.focus();
        }
      },
      []
    );

    const resolvedAriaLabel =
      ariaLabel ?? (!ariaLabelledBy ? "대화상자" : undefined);

    return (
      <dialog
        ref={dialogRef}
        role={role === "alertdialog" ? "alertdialog" : undefined}
        aria-labelledby={ariaLabelledBy}
        aria-label={resolvedAriaLabel}
        aria-describedby={ariaDescribedBy}
        className={`pst-sheet-dialog ${dialogClassName}`.trim()}
        onKeyDown={handleDialogKeyDown}
        onCancel={(event) => {
          event.preventDefault();
          if (closeOnEscape) {
            void closeModal();
          }
        }}
        onPointerDown={(event) => {
          if (!closeOnBackdrop) {
            pointerOutsideRef.current = false;
            return;
          }
          pointerOutsideRef.current = isPointerOutsideRect(
            event.nativeEvent,
            panelRef.current
          );
        }}
        onPointerUp={(event) => {
          if (!closeOnBackdrop) {
            pointerOutsideRef.current = false;
            return;
          }
          const outside = isPointerOutsideRect(
            event.nativeEvent,
            panelRef.current
          );
          const startedOutside = pointerOutsideRef.current;
          pointerOutsideRef.current = false;
          if (startedOutside && outside) {
            void closeModal();
          }
        }}
      >
        <div
          ref={panelRef}
          style={panelStyle}
          className={`pst-sheet-panel ${panelClassName}`.trim()}
          {...panelProps}
        >
          {children}
        </div>
      </dialog>
    );
  }
);
