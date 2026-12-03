import type { LinkProps } from "@sosthirbazar/ui/layout"
import { Link } from "@tanstack/react-router"

/** Renders `@sosthirbazar/ui` links (page header, breadcrumbs) with the router's Link. */
export function routerLink(_item: { href?: string | undefined }, props: LinkProps) {
  const { href, ref: _ref, ...rest } = props
  return <Link {...(rest as Record<string, unknown>)} to={href ?? "/"} />
}
