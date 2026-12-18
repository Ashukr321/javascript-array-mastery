"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/** "⌘" on Apple platforms, "Ctrl" elsewhere (and on the server). */
export function useModKey() {
    return useSyncExternalStore(
        noop,
        () =>
            /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
                ? "⌘"
                : "Ctrl",
        () => "Ctrl",
    );
}

const DESKTOP = "(min-width: 1024px)";
export function useIsDesktop() {
    return useSyncExternalStore(
        (cb) => {
            const mq = window.matchMedia(DESKTOP);
            mq.addEventListener("change", cb);
            return () => mq.removeEventListener("change", cb);
        },
        () => window.matchMedia(DESKTOP).matches,
        () => true,
    );
}

export function useIsDark() {
    return useSyncExternalStore(
        (cb) => {
            const mo = new MutationObserver(cb);
            mo.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ["class"],
            });
            return () => mo.disconnect();
        },
        () => document.documentElement.classList.contains("dark"),
        () => true,
    );
}

export const ZOOM = { min: 70, max: 160, step: 10, initial: 100 };
/** Next zoom level, clamped; dir 0 resets. */
export const stepZoom = (z: number, dir: -1 | 0 | 1) =>
    dir === 0
        ? ZOOM.initial
        : Math.min(ZOOM.max, Math.max(ZOOM.min, z + dir * ZOOM.step));

// The --zoom variable on <html> is the store; the pre-paint script in layout.tsx sets it first.
const root = () => document.documentElement;
export function setZoom(z: number) {
    root().style.setProperty("--zoom", `${z}%`);
    try {
        localStorage.setItem("zoom", String(z));
    } catch {}
}
export function useZoom() {
    return useSyncExternalStore(
        (cb) => {
            const mo = new MutationObserver(cb);
            mo.observe(root(), {
                attributes: true,
                attributeFilter: ["style"],
            });
            return () => mo.disconnect();
        },
        () => parseInt(root().style.getPropertyValue("--zoom")) || ZOOM.initial,
        () => ZOOM.initial,
    );
}
