import { cn } from "@/shared/cn";

/**
 * The shape of one access group a user can join. Only what the form needs is
 * named, so the component does not depend on the generated API type.
 */
export type GroupOption = {
  id: string;
  name: string;
  isBuiltin?: boolean;
};

export type GroupCheckboxListProps = {
  groups: GroupOption[];
  value: string[];
  onChange?: (next: string[]) => void;
  readOnly?: boolean;
  /** Prefix for the input ids; the create and edit forms never share a page. */
  idPrefix?: string;
};

/**
 * GroupCheckboxList is the group multi-select of the user form. A user's
 * permissions are the union of their groups, so the choice is a set: checkboxes
 * show every group at once and no group can be picked twice.
 */
export function GroupCheckboxList({
  groups,
  value,
  onChange,
  readOnly = false,
  idPrefix = "user-group",
}: GroupCheckboxListProps) {
  if (groups.length === 0) {
    return <p className="mt-1 text-sm text-ink-muted">Belum ada grup akses yang dapat dipilih.</p>;
  }

  const toggle = (groupId: string, checked: boolean) => {
    if (!onChange) {
      return;
    }
    onChange(checked ? [...value, groupId] : value.filter((id) => id !== groupId));
  };

  return (
    <ul className="mt-2 grid gap-2 sm:grid-cols-2">
      {groups.map((group) => {
        const checked = value.includes(group.id);
        const inputId = `${idPrefix}-${group.id}`;
        return (
          <li key={group.id}>
            <label
              htmlFor={inputId}
              className={cn("flex items-center gap-2 text-sm text-ink", readOnly && "opacity-80")}
            >
              <input
                id={inputId}
                type="checkbox"
                className="size-4 accent-brand-blue-dark"
                checked={checked}
                disabled={readOnly}
                onChange={(event) => toggle(group.id, event.target.checked)}
              />
              <span>
                {group.name}
                {group.isBuiltin && <span className="text-ink-muted"> (bawaan)</span>}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
