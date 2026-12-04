"use client";

import * as TopLoaderPkg from "nextjs-toploader";
import type { ComponentType } from "react";

type TopLoaderProps = { color?: string; height?: number; showSpinner?: boolean; shadow?: string | false };

function resolveComponent(mod: unknown): ComponentType<TopLoaderProps> | null {
  let current: unknown = mod;
  for (let i = 0; i < 4; i++) {
    if (typeof current === "function") return current as ComponentType<TopLoaderProps>;
    if (current && typeof current === "object" && "default" in current) {
      current = (current as { default: unknown }).default;
    } else {
      break;
    }
  }
  return null;
}

const NextTopLoader = resolveComponent(TopLoaderPkg);

export function TopLoader() {
  if (!NextTopLoader) return null;
  // Brand green (--color-emerald-500), no spinner.
  return (
    <NextTopLoader
      color="#228b3e"
      height={3}
      showSpinner={false}
      shadow="0 0 10px #228b3e,0 0 5px #228b3e"
    />
  );
}
