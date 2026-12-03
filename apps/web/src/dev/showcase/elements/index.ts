import type { Section } from "../types";
import { buttons } from "./buttons";
import { chat } from "./chat";
import { choices } from "./choices";
import { datesCharts } from "./dates-charts";
import { display } from "./display";
import { feedback } from "./feedback";
import { inputs } from "./inputs";
import { layout } from "./layout";
import { menus } from "./menus";
import { misc } from "./misc";
import { navigation } from "./navigation";
import { overlays } from "./overlays";
import { sortable } from "./sortable";

/** One page for each family of the elements of `@bagdad/ui`. */
export const elementSections: Section[] = [
  buttons,
  inputs,
  choices,
  feedback,
  display,
  navigation,
  overlays,
  menus,
  datesCharts,
  layout,
  chat,
  sortable,
  misc,
];
