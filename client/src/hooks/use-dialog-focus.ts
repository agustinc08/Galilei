"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

type DialogOptions = {
  open: boolean;
  busy?: boolean;
  onDismiss: () => void;
};

const tabStops = [
  "button", "input", "select", "textarea", "a[href]", "[tabindex]",
].join(",");

/** Keep keyboard navigation in a confirmation dialog and start on its safe action. */
export function useDialogFocus<T extends HTMLElement = HTMLElement>({
  open,
  busy = false,
  onDismiss,
}: DialogOptions) {
  const dialogRef = useRef<T | null>(null);
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  // WebKit leaves focus on the page when a button is activated by pointer.
  const triggerRef = useRef<HTMLElement | null>(null);
  const rememberTrigger = (trigger: HTMLElement) => { triggerRef.current = trigger; };

  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current ?? document.activeElement;
    cancelRef.current?.focus();
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus();
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeys = (event: KeyboardEvent) => {
      const dialog = dialogRef.current;
      if (!dialog || event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        if (!busy) onDismiss();
        return;
      }
      if (event.key !== "Tab") return;
      const controls = Array.from(dialog.querySelectorAll<HTMLElement>(tabStops))
        .filter(el => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      const active = document.activeElement;
      if (!first || !dialog.contains(active) || active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener("keydown", handleKeys);
    return () => document.removeEventListener("keydown", handleKeys);
  }, [open, busy, onDismiss]);

  return { dialogRef, cancelRef, rememberTrigger };
}
