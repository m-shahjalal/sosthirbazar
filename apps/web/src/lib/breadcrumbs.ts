import "@tanstack/react-router"

/** Nav section a page lives under; rendered as non-link text (keys of `admin.nav`). */
export type CrumbSection = "catalog" | "sales" | "onlineStore" | "system"

/**
 * One step a route contributes to the trail. `label` is a full i18n key (`admin.nav.products`)
 * or a function of the route's loader data (return undefined to skip the step, e.g. while the
 * data is missing on a not-found page). `to` makes it a link; the last step is always the current page.
 */
/** Loader data of any route: crumbs of different routes share one list, so the data type cannot be narrowed here. */
// biome-ignore lint/suspicious/noExplicitAny: heterogeneous loader data
export type LoaderData = any

export interface Crumb {
  section?: CrumbSection
  label: string | ((data: LoaderData) => string | undefined)
  /** Link target; a function of the loader data for pages whose address depends on it (a product's details). */
  to?: string | ((data: LoaderData) => string | undefined)
}

declare module "@tanstack/react-router" {
  interface StaticDataRouteOption {
    /** Breadcrumb steps this route adds; steps of all matched routes are concatenated, root first. */
    crumbs?: readonly Crumb[]
  }
}

/** Typed helper so a route can declare its crumbs next to its loader. */
export function crumbs<TData = LoaderData>(
  ...steps: readonly {
    section?: CrumbSection
    label: string | ((data: TData) => string | undefined)
    to?: string | ((data: TData) => string | undefined)
  }[]
): readonly Crumb[] {
  return steps as readonly Crumb[]
}
