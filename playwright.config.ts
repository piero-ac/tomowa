import { defineConfig, devices } from "@playwright/test";

const apiUrl = "http://localhost:3001";
const webUrl = "http://localhost:5173";

/**
 * Browser acceptance tests: the web app driven as a demo Persona against the
 * real API and local Supabase. The API and web app start here (or are reused
 * when already running on their ports, outside CI); global setup then starts
 * Supabase if needed and resets the Demo Baseline.
 */
export default defineConfig({
	testDir: "./e2e",
	globalSetup: "./e2e/global-setup.ts",
	// Every test shares one database, and some tests reset it.
	fullyParallel: false,
	workers: 1,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? "github" : "list",
	use: {
		baseURL: webUrl,
		trace: "retain-on-failure",
	},
	projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
	webServer: [
		{
			command: "npx tsx src/server.ts",
			url: `${apiUrl}/health`,
			reuseExistingServer: !process.env.CI,
			env: {
				PORT: "3001",
				// The local .env leaves the web app's origin out.
				CORS_ALLOWED_ORIGINS: webUrl,
				// The suite signs in as a Persona more often than the
				// 10-per-15-minutes default allows.
				DEMO_LOGIN_RATE_LIMIT_MAX: "1000",
			},
		},
		{
			command: "npm run dev -w @tomowa/web -- --port 5173 --strictPort",
			url: webUrl,
			reuseExistingServer: !process.env.CI,
			// Takes precedence over web/.env.local.
			env: { VITE_API_BASE_URL: apiUrl },
		},
	],
});
