import { api } from "./api"
import type { LibraryEntry, UnitEntry } from "./variants"

export interface Libraries {
  units: UnitEntry[]
  options: LibraryEntry[]
  attributes: LibraryEntry[]
}

/** Units, options and attributes with their values: what the product form offers. (Up to 100 of each.) */
export async function loadLibraries(): Promise<Libraries> {
  const [units, options, attributes] = await Promise.all([
    api.get<{ rows: UnitEntry[] }>("/admin/settings/units?pageSize=100&sort=order.asc"),
    api.get<{ rows: LibraryEntry[] }>("/admin/settings/options?pageSize=100&sort=order.asc"),
    api.get<{ rows: LibraryEntry[] }>("/admin/settings/attributes?pageSize=100&sort=order.asc"),
  ])
  return { units: units.rows, options: options.rows, attributes: attributes.rows }
}
