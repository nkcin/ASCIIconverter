/**
 * Cached prefers-reduced-motion flag.
 * Animated effects should freeze to a single frame when this is true.
 * Video / webcam playback is left alone (user-controlled media).
 *
 * Evaluated once at module load and kept in sync via the matchMedia
 * `change` event so rAF loops do not re-query every frame.
 */

let reducedMotion = false;
let listenerAttached = false;

function ensureReducedMotionListener(): void {
    if (listenerAttached) return;
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return;
    }

    try {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        reducedMotion = query.matches;
        const onChange = (event: MediaQueryListEvent | MediaQueryList) => {
            reducedMotion = event.matches;
        };

        if (typeof query.addEventListener === 'function') {
            query.addEventListener('change', onChange);
        } else if (typeof query.addListener === 'function') {
            // Safari < 14 exposes the older MediaQueryList listener API.
            query.addListener(onChange);
        }
        listenerAttached = true;
    } catch {
        reducedMotion = false;
    }
}

/** Eagerly bind when the module loads in a browser. */
ensureReducedMotionListener();

export function prefersReducedMotion(): boolean {
    // Lazily attach if the module was first imported in a non-window environment
    // (e.g. Vitest) and is later called after `window` is available.
    ensureReducedMotionListener();
    return reducedMotion;
}

/**
 * Test helper: override the cached flag without touching matchMedia.
 * Not used by production code.
 */
export function __setPrefersReducedMotionForTests(value: boolean): void {
    reducedMotion = value;
    listenerAttached = true;
}
