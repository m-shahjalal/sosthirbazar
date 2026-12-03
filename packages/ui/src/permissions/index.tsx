import {
  cloneElement,
  createContext,
  type ReactElement,
  type ReactNode,
  useContext,
  useId,
} from "react";

/** Anything but true denies. This only affects what is shown; the server must check again. */
export type CheckPermission = (permission: string) => boolean | undefined;

const PermissionContext = createContext<CheckPermission>(() => undefined);

export function PermissionProvider({
  can,
  children,
}: {
  can: CheckPermission;
  children: ReactNode;
}) {
  return <PermissionContext value={can}>{children}</PermissionContext>;
}

export function usePermissions(): (permission: string) => boolean {
  const can = useContext(PermissionContext);
  return (permission) => can(permission) === true;
}

export function usePermission(permission: string): boolean {
  return usePermissions()(permission);
}

interface ActionProps {
  "aria-disabled"?: boolean;
  "aria-describedby"?: string;
  title?: string;
  type?: "button";
  onClick?: (event: { preventDefault: () => void; stopPropagation: () => void }) => void;
}

type CanProps =
  | { permission: string; mode?: "hide"; fallback?: ReactNode; children: ReactNode }
  | {
      permission: string;
      mode: "disable";
      reason: string;
      /** A button. Its handlers are replaced while the permission is missing. */
      children: ReactElement<ActionProps>;
    };

export function Can(props: CanProps) {
  const allowed = usePermission(props.permission);
  const id = useId();
  if (allowed) return props.children;
  if (props.mode !== "disable") return props.fallback ?? null;
  return (
    <>
      {/* Not natively disabled, so that it can be focused and its reason is read. */}
      {cloneElement(props.children, {
        "aria-disabled": true,
        "aria-describedby": id,
        title: props.reason,
        type: "button",
        onClick: (event) => {
          event.preventDefault();
          event.stopPropagation();
        },
      })}
      <span id={id} className="sr-only">
        {props.reason}
      </span>
    </>
  );
}
