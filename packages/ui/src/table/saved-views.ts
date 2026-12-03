export interface SavedView<Q> {
  id: string;
  name: string;
  query: Q;
}

/** Storage behind the saved views menu. Every call is async so a server can back it. */
export interface SavedViewAdapter<Q> {
  list: () => Promise<SavedView<Q>[]>;
  save: (view: { name: string; query: Q }) => Promise<SavedView<Q>>;
  remove: (id: string) => Promise<void>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

let counter = 0;
function newId(): string {
  counter += 1;
  try {
    return crypto.randomUUID();
  } catch {
    return `view-${Date.now().toString(36)}-${counter}`;
  }
}

/**
 * Keeps saved views in localStorage. Stored data is untrusted: each entry must have a string id
 * and name and a query that `parse` accepts (returns null to reject), and bad entries are
 * dropped. When storage is blocked or full, views live in memory for the session instead.
 */
export function createLocalStorageViews<Q>(
  key: string,
  parse: (input: unknown) => Q | null,
): SavedViewAdapter<Q> {
  let memory: SavedView<Q>[] | null = null;

  function read(): SavedView<Q>[] {
    if (memory) return memory;
    const storage = getStorage();
    if (!storage) return [];
    let raw: string | null;
    try {
      raw = storage.getItem(key);
    } catch {
      return [];
    }
    if (raw === null) return [];
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return [];
    }
    if (!Array.isArray(data)) return [];
    const views: SavedView<Q>[] = [];
    for (const entry of data as unknown[]) {
      if (!isRecord(entry)) continue;
      const { id, name } = entry;
      if (typeof id !== "string" || typeof name !== "string" || name.trim() === "") continue;
      const query = parse(entry.query);
      if (query === null) continue;
      if (views.some((view) => view.id === id)) continue;
      views.push({ id, name, query });
    }
    return views;
  }

  function write(views: SavedView<Q>[]): void {
    memory = views;
    const storage = getStorage();
    if (!storage) return;
    try {
      storage.setItem(key, JSON.stringify(views));
    } catch {
      // Blocked or full: the in-memory copy keeps working for this session.
    }
  }

  return {
    list: async () => read(),
    save: async ({ name, query }) => {
      const view: SavedView<Q> = { id: newId(), name: name.trim(), query };
      write([...read(), view]);
      return view;
    },
    remove: async (id) => {
      write(read().filter((view) => view.id !== id));
    },
  };
}
