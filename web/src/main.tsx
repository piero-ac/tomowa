import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter } from "react-router";

import { App } from "./app/app";
import { routes } from "./app/routes";

// Set at build time (web/.env.local for dev, the host's env for deploys).
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL;
if (!apiBaseUrl) {
	throw new Error("VITE_API_BASE_URL is not set. See web/.env.example.");
}

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element.");

createRoot(root).render(
	<StrictMode>
		<App router={createBrowserRouter(routes)} apiBaseUrl={apiBaseUrl} />
	</StrictMode>,
);
