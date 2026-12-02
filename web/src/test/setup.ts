import "@testing-library/jest-dom/vitest";

import { cleanup } from "@testing-library/react";

import { server } from "./msw/server";
import { resetSystemColorScheme } from "./system-color-scheme";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));

afterEach(() => {
	cleanup();
	server.resetHandlers();
	server.events.removeAllListeners();
	localStorage.clear();
	document.documentElement.className = "";
	resetSystemColorScheme();
});

afterAll(() => server.close());
