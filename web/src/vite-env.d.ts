/// <reference types="vite/client" />

interface ImportMetaEnv {
	/** The Tomowa API origin, e.g. http://localhost:3000. Read at build time. */
	readonly VITE_API_BASE_URL?: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
