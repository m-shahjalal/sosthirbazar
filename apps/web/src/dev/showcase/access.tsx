import { useFormatter, useNow } from "@sosthirbazar/i18n";
import { type AppCommand, CommandButton, CommandProvider, useCommands } from "@sosthirbazar/ui/command";
import { Button } from "@sosthirbazar/ui/elements/button";
import { NativeSelect, NativeSelectOption } from "@sosthirbazar/ui/elements/native-select";
import { Can, PermissionProvider } from "@sosthirbazar/ui/permissions";
import { useState } from "react";
import type { Section } from "./types";

const roles = {
  admin: ["item.edit", "item.delete"],
  manager: ["item.edit"],
  viewer: [],
  unknown: undefined,
} satisfies Record<string, string[] | undefined>;
type Role = keyof typeof roles;

const commands: AppCommand[] = [
  { id: "edit", label: "Edit item", group: "Items", permission: "item.edit", run: () => {} },
  { id: "delete", label: "Delete item", group: "Items", permission: "item.delete", run: () => {} },
  {
    id: "fail",
    label: "Failing command",
    group: "Tests",
    run: () => Promise.reject(new Error("x")),
  },
  ...Array.from({ length: 500 }, (_, n) => ({
    id: `n${n}`,
    label: `Command number ${n}`,
    group: "Many",
    run: () => {
      document.title = `Ran ${n}`;
    },
  })),
];

function Actions() {
  useCommands(commands);
  return (
    <div className="flex flex-wrap gap-2">
      <Can permission="item.edit">
        <Button>Edit</Button>
      </Can>
      <Can permission="item.delete" mode="disable" reason="Only an admin can delete.">
        <Button variant="destructive">Delete</Button>
      </Can>
      <CommandButton />
    </div>
  );
}

function Access() {
  const [role, setRole] = useState<Role>("viewer");
  const granted: readonly string[] | undefined = roles[role];
  return (
    <PermissionProvider can={(permission) => granted?.includes(permission)}>
      <CommandProvider>
        <NativeSelect
          aria-label="Permission set"
          value={role}
          onChange={(event) => {
            const next = event.target.value;
            if (next in roles) setRole(next as Role);
          }}
        >
          {Object.keys(roles).map((name) => (
            <NativeSelectOption key={name} value={name}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Actions />
      </CommandProvider>
    </PermissionProvider>
  );
}

function Formats() {
  const format = useFormatter();
  const now = useNow();
  return (
    <ul data-formats className="grid gap-1">
      <li>{format.number(1234567.5)}</li>
      <li>{format.number(0.256, { style: "percent" })}</li>
      <li>{format.number(1234.5, { style: "currency", currency: "BDT" })}</li>
      <li>{format.dateTime(now, { dateStyle: "long", timeStyle: "short" })}</li>
      <li>{format.relativeTime(new Date(now.getTime() - 3 * 86_400_000), now)}</li>
    </ul>
  );
}

export const accessSections: Section[] = [
  { id: "access", group: "Access", title: "Permissions and commands", Content: Access },
  { id: "formats", group: "Languages", title: "Formats", Content: Formats },
];
