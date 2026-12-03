import { createAuthClient } from "better-auth/client"
import { adminClient } from "better-auth/client/plugins"

import { ac, roles } from "@sosthirbazar/api/permissions"

/** Browser-side Better Auth client. The API is on another origin, so cookies are sent with "include". */
export const authClient = createAuthClient({
  baseURL: import.meta.env.VITE_API_URL ?? "http://localhost:4000",
  fetchOptions: { credentials: "include" },
  plugins: [adminClient({ ac, roles })],
})
