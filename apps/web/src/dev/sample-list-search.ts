import { createListSearch } from "../lib/list-search";

export const listSearch = createListSearch({
  sortIds: ["name", "amount"],
  filterIds: ["status", "name"],
});
