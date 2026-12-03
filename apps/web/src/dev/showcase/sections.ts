import { accessSections } from "./access";
import { elementSections } from "./elements";
import { formSections } from "./forms";
import { layoutSections } from "./layouts";
import { overlaySections } from "./overlays";
import type { Section } from "./types";

export const sections: readonly Section[] = [
  ...elementSections,
  ...overlaySections,
  ...formSections,
  ...accessSections,
  ...layoutSections,
];
