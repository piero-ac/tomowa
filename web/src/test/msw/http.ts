import { createOpenApiHttp } from "openapi-msw";

import type { paths } from "@/api/schema.gen";

// The base URL the app talks to in tests. renderApp passes it to <App>.
export const TEST_API_BASE_URL = "http://api.test";

// MSW's `http`, typed from openapi.yaml: paths, params, bodies and responses
// must match the API contract. Use it for every handler.
export const http = createOpenApiHttp<paths>({ baseUrl: TEST_API_BASE_URL });
