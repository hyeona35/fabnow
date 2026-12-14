"use client";

import { useEffect } from "react";
import { useToast, type ToastItem } from "@/context/OverlayContext";

type ToastPayload = Omit<ToastItem, "id">;
type ToastListener = (toast: ToastPayload) => void;

const listeners = new Set<ToastListener>();

/**
 * Emits a toast notification from providers mounted above OverlayProvider
 * (e.g., WatchlistProvider, CompareProvider) so modals rendered by OverlayProvider
 * can safely consume those contexts while still triggering Undo-capable toasts.
 */
export function emitToast(toast: ToastPayload): void {
  for (const listener of listeners) {
    listener(toast);
  }
}

export function ToastBridgeListener() {
  const { showToast } = useToast();

  useEffect(() => {
    const handler: ToastListener = (toast) => {
      showToast(toast);
    };
    listeners.add(handler);
    return () => {
      listeners.delete(handler);
    };
  }, [showToast]);

  return null;
}
