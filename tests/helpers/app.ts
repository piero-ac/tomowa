import { createServer } from "node:http";

import { app as expressApp } from "../../src/app.js";

/**
 * The API, listening on 127.0.0.1 for the whole test file. Pass this to
 * supertest, never the bare Express app.
 *
 * Given the bare app, supertest calls `listen(0)` for every request, which
 * binds all interfaces, then connects to 127.0.0.1. On macOS that random port
 * can already be held on 127.0.0.1 by another local process (editor helpers,
 * local agents), and the request reaches that process instead: a stray 401,
 * 404 or socket hang up roughly once per 5,000 requests. Binding 127.0.0.1
 * itself cannot share a port with another 127.0.0.1 listener.
 */
export const app = createServer(expressApp);

await new Promise<void>((resolve, reject) => {
	app.once("error", reject);
	app.listen(0, "127.0.0.1", resolve);
});

// Don't keep the test worker alive once the file's tests are done.
app.unref();

/** The Express app itself, for checks on its settings. Don't pass it to supertest. */
export { expressApp };
