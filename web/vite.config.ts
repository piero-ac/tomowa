import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: {
			"@": fileURLToPath(new URL("./src", import.meta.url)),
		},
	},
	test: {
		environment: "jsdom",
		globals: true,
		setupFiles: ["./src/test/setup.ts"],
		include: ["src/**/*.test.{ts,tsx}"],
		css: false,
		// Node 25+ ships its own (empty) localStorage global, which hides jsdom's.
		execArgv: ["--no-experimental-webstorage"],
		// Screen-level tests render the whole app; jsdom can be slow on CI.
		testTimeout: 15000,
		// The "browser" time zone in tests, so fallbacks are deterministic: no
		// clock changes, and unlike every Persona fixture's zone.
		env: { TZ: "Africa/Nairobi" },
	},
});
