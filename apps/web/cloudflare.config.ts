import { defineConfig } from "cf/config";

/**
 * Wrangler environments are selected through ctx.mode and the cf --mode flag.
 * @see https://developers.cloudflare.com/workers/wrangler/environments/
 */

export default defineConfig((ctx) => {
	switch (ctx.mode) {
		case "dev": {
			return {
				worker: {
					name: "sosthirbazar-admin-dev",
					compatibilityDate: "2025-05-01",
					compatibilityFlags: [
						"nodejs_compat",
					],
					entrypoint: "@tanstack/react-start/server-entry",
					observability: {
						enabled: true,
					},
					domains: [
						"dev-admin.sosthirbazar.com",
					],
				},
			};
		}
		default: {
			return {
				worker: {
					name: "sosthirbazar-admin",
					compatibilityDate: "2025-05-01",
					compatibilityFlags: [
						"nodejs_compat",
					],
					entrypoint: "@tanstack/react-start/server-entry",
					observability: {
						enabled: true,
					},
				},
			};
		}
	}
});
