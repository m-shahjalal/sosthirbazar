export interface AppCommand {
  id: string;
  label: string;
  group: string;
  keywords?: readonly string[];
  permission?: string;
  run: () => unknown;
}

export interface CommandStore {
  subscribe: (listener: () => void) => () => void;
  get: () => readonly AppCommand[];
  register: (commands: readonly AppCommand[]) => () => void;
}

export function createCommandStore(): CommandStore {
  let all: readonly AppCommand[] = [];
  const listeners = new Set<() => void>();
  const publish = (next: readonly AppCommand[]) => {
    all = next;
    for (const listener of listeners) listener();
  };
  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => all,
    register(commands) {
      const ids = new Set(all.map((command) => command.id));
      for (const { id } of commands) {
        if (ids.has(id)) throw new Error(`Command "${id}" is already registered.`);
        ids.add(id);
      }
      publish([...all, ...commands]);
      return () => publish(all.filter((command) => !commands.includes(command)));
    },
  };
}

const normalize = (text: string) => text.normalize("NFC").toLowerCase().trim();

/** Matches every typed word in the label or keywords. Labels that start with the text come first. */
export function searchCommands(
  commands: readonly AppCommand[],
  search: string,
): readonly AppCommand[] {
  const text = normalize(search);
  if (!text) return commands;
  const words = text.split(/\s+/);
  const ranked = commands.flatMap((command) => {
    const label = normalize(command.label);
    const all = [label, ...(command.keywords ?? []).map(normalize)].join(" ");
    if (!words.every((word) => all.includes(word))) return [];
    return [{ command, rank: label.startsWith(text) ? 0 : label.includes(text) ? 1 : 2 }];
  });
  return ranked.sort((a, b) => a.rank - b.rank).map(({ command }) => command);
}

export function groupCommands(commands: readonly AppCommand[]) {
  const groups = new Map<string, AppCommand[]>();
  for (const command of commands) {
    const group = groups.get(command.group);
    if (group) group.push(command);
    else groups.set(command.group, [command]);
  }
  return [...groups].map(([label, items]) => ({ label, items }));
}
