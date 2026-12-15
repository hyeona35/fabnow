import React from "react";

export interface SkipLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  /** Target landmark anchor ID (defaults to "#main-content"). */
  href?: string;
  /** Visible label when focused (defaults to "본문으로 건너뛰기"). */
  label?: string;
}

/**
 * Shared accessible SkipLink primitive for pstui.
 * Visually hidden until keyboard-focused, then floats above navigation chrome
 * with high-contrast surface and focus-ring tokens (WCAG 2.2 SC 2.4.1).
 */
export function SkipLink({
  href = "#main-content",
  label = "본문으로 건너뛰기",
  className = "",
  children,
  ...rest
}: SkipLinkProps) {
  return (
    <a
      href={href}
      className={`sr-only focus:not-sr-only focus:fixed focus:top-[calc(12px+var(--safe-top,0px))] focus:start-[calc(12px+var(--safe-left,0px))] focus:z-[60] focus:inline-flex focus:items-center focus:justify-center focus:min-h-11 focus:px-4 focus:py-2.5 focus:rounded-2xl bg-[var(--bg-elevated)] text-[var(--label-primary)] border-2 border-[var(--focus-ring,var(--focus-ring-color,var(--accent-primary-text)))] text-sm font-bold tracking-tight no-underline shadow-lg focus:outline-2 focus:outline-offset-2 focus:outline-[color:var(--focus-ring,var(--focus-ring-color,var(--accent-primary-text)))] ${className}`.trim()}
      {...rest}
    >
      {children ?? label}
    </a>
  );
}
