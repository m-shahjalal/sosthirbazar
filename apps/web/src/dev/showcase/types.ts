import type { ComponentType } from "react";

export interface Section {
  id: string;
  group: string;
  title: string;
  Content: ComponentType;
  /** Shows the content without the showcase frame, for whole pages. */
  fullPage?: boolean;
}
