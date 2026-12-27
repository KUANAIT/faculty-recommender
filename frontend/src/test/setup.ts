import { vi } from "vitest";

// jsdom has no layout, so it does not implement scrolling; <ScrollRestoration> calls it.
window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
