"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * "Hide amounts" — the eye toggle banking apps have. Blurs every money value
 * (anything with the `gw-amount` class) so the app can be opened in public
 * or shown to someone without revealing balances.
 *
 * Remembered per device. The state lives on <html data-amounts="hidden">,
 * set by AmountsInitScript before first paint so hidden amounts never flash.
 */
const KEY = "gw:hide-amounts";
const EVENT = "gw:amounts-visibility";

function readHidden() {
  return typeof document !== "undefined" && document.documentElement.dataset.amounts === "hidden";
}

export function setAmountsHidden(hidden: boolean) {
  const root = document.documentElement;
  if (hidden) root.dataset.amounts = "hidden";
  else delete root.dataset.amounts;
  try {
    localStorage.setItem(KEY, hidden ? "1" : "0");
  } catch {
    /* storage blocked — works for this visit only */
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: hidden }));
}

/** Every toggle on screen stays in sync (header + Savings card). */
export function useAmountsHidden(): [boolean, () => void] {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    setHidden(readHidden());
    const onChange = (e: Event) => setHidden((e as CustomEvent<boolean>).detail);
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);
  const toggle = useCallback(() => setAmountsHidden(!readHidden()), []);
  return [hidden, toggle];
}

/** Inline in <head>: applies the saved choice before anything renders. */
export function AmountsInitScript() {
  const js = `try{if(localStorage.getItem("${KEY}")==="1")document.documentElement.dataset.amounts="hidden"}catch(e){}`;
  return <script dangerouslySetInnerHTML={{ __html: js }} />;
}

export function AmountsToggle({ className, size = 18 }: { className?: string; size?: number }) {
  const [hidden, toggle] = useAmountsHidden();
  const Icon = hidden ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={hidden}
      aria-label={hidden ? "Show amounts" : "Hide amounts"}
      title={hidden ? "Show amounts" : "Hide amounts"}
      className={cn("gw-press flex items-center justify-center rounded-full transition-colors", className)}
    >
      <Icon size={size} />
    </button>
  );
}
