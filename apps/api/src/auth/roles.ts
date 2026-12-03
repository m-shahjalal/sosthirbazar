import type { Role } from "./permissions"

export type { Role }
export interface AuthUser {
  id: string
  name: string
  email: string
  role: Role
}
