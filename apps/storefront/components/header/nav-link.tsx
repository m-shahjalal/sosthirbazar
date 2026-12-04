import Link from "next/link";
import type { ComponentProps } from "react";
import { isExternal, legacyHref } from "@/lib/nav-nodes";

/** A shop link goes through the client router; an admin-entered external URL opens as a plain anchor. */
export function NavLink({ href, children, ...rest }: Omit<ComponentProps<"a">, "href"> & { href: string }) {
  if (isExternal(href)) {
    return (
      <a href={href} rel="noopener noreferrer" {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={legacyHref(href)} {...rest}>
      {children}
    </Link>
  );
}
