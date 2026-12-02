import js from "@eslint/js";
import { defineConfig } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier";
import tseslint from "typescript-eslint";

export default defineConfig(
	{
		ignores: [
			"dist/**",
			"node_modules/**",
			"supabase/**",
			// The web app has its own ESLint config (web/eslint.config.js).
			"web/**",
		],
	},
	{
		files: ["**/*.ts"],
		extends: [
			js.configs.recommended,
			tseslint.configs.recommended,
			tseslint.configs.stylistic,
		],
		rules: {
			"no-undef": "off",
		},
	},
	{
		files: ["tests/integration/**/*.ts"],
		rules: {
			"no-restricted-imports": [
				"error",
				{
					patterns: [
						{
							group: ["**/src/app.js"],
							message:
								"Import `app` from tests/helpers/app.js: it listens on 127.0.0.1, so supertest can't reach another local process.",
						},
					],
				},
			],
		},
	},
	eslintConfigPrettier,
);
