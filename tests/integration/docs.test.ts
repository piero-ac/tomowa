import request from "supertest";
import { describe, expect, it } from "vitest";

import { app } from "../helpers/app.js";

describe("API documentation", () => {
	it("serves the OpenAPI document without authentication", async () => {
		const response = await request(app).get("/openapi.json");

		expect(response.status).toBe(200);
		expect(response.type).toBe("application/json");
		expect(response.body).toMatchObject({
			openapi: "3.1.0",
			security: [{ bearerAuth: [] }],
		});
		expect(response.body.paths).toHaveProperty("/health");
		expect(response.body.paths).toHaveProperty("/api/demo/login");
		expect(response.body.paths).toHaveProperty("/api/sessions");
		expect(response.body.paths).toHaveProperty("/api/availabilities");
		expect(response.body.paths).toHaveProperty(
			"/api/availabilities/{availabilityId}",
		);
		expect(response.body.paths).toHaveProperty([
			"/api/availabilities/{availabilityId}/openings",
		]);
		expect(response.body.paths).toHaveProperty("/api/me/availabilities");
		expect(response.body.paths).toHaveProperty("/api/owners");
		expect(response.body.paths).toHaveProperty(
			"/api/owners/{ownerId}/availabilities",
		);
		expect(response.body.paths["/api/demo/login"].post.security).toEqual([]);
		expect(response.body.components.securitySchemes.bearerAuth).toMatchObject({
			type: "http",
			scheme: "bearer",
			bearerFormat: "JWT",
		});
	});

	it("describes Availabilities in the API overview", async () => {
		const response = await request(app).get("/openapi.json");

		expect(response.body.info.description).toContain("Availabilities");
	});

	it("documents the rate limit on every /api operation", async () => {
		const response = await request(app).get("/openapi.json");
		const methods = ["get", "post", "put", "patch", "delete"];
		const missing: string[] = [];

		for (const [path, pathItem] of Object.entries<Record<string, unknown>>(
			response.body.paths,
		)) {
			if (!path.startsWith("/api/")) continue;
			for (const method of methods) {
				const operation = pathItem[method] as
					{ responses: Record<string, { $ref?: string }> } | undefined;
				if (
					operation &&
					operation.responses["429"]?.$ref !==
						"#/components/responses/TooManyRequests"
				) {
					missing.push(`${method.toUpperCase()} ${path}`);
				}
			}
		}

		expect(missing).toEqual([]);
	});

	it("serves the Swagger UI without authentication", async () => {
		const response = await request(app).get("/docs/");

		expect(response.status).toBe(200);
		expect(response.type).toBe("text/html");
		expect(response.text).toContain("Tomowa API Documentation");
	});

	it("serves Swagger UI static assets", async () => {
		const response = await request(app).get("/docs/swagger-ui.css");

		expect(response.status).toBe(200);
		expect(response.type).toBe("text/css");
	});
});
