import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";
import { toast } from "sonner";

import { server } from "./msw/server";
import { resetSystemColorScheme } from "./system-color-scheme";

// jsdom lacks these; Radix popovers and cmdk (the Combobox) use them.
globalThis.ResizeObserver ??= class {
	observe() {
		// Nothing resizes in jsdom.
	}
	unobserve() {
		// Nothing to stop observing.
	}
	disconnect() {
		// Nothing to disconnect.
	}
};
Element.prototype.scrollIntoView ??= () => {
	// jsdom doesn't scroll.
};

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

afterEach(() => {
	cleanup();
	// Sonner keeps toasts in a module-level store; don't leak them into the next test.
	toast.dismiss();
	server.resetHandlers();
	server.events.removeAllListeners();
	localStorage.clear();
	document.documentElement.className = "";
	resetSystemColorScheme();
});

afterAll(() => server.close());
