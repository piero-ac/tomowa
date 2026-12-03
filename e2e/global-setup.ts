import { execFileSync } from "node:child_process";

import { resetDemo } from "./support/demo.js";

/** Starts local Supabase when it isn't running, then resets the Demo Baseline. */
export default function globalSetup() {
	if (!isSupabaseRunning()) {
		console.log("Starting local Supabase…");
		execFileSync("npx", ["supabase", "start"], { stdio: "inherit" });
	}

	resetDemo();
}

function isSupabaseRunning() {
	try {
		execFileSync("npx", ["supabase", "status"], { stdio: "ignore" });
		return true;
	} catch {
		return false;
	}
}
