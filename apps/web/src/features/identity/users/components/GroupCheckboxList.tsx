import { cn } from "@/shared/cn";
import { FieldHint } from "@/shared/ui/FieldMessage";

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
  /** The id of the error under the list, so it is read with the group of checkboxes. */
  "aria-describedby"?: string;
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
  "aria-describedby": describedBy,
}: GroupCheckboxListProps) {
  if (groups.length === 0) {
    return <FieldHint>Belum ada grup akses yang dapat dipilih.</FieldHint>;
  }

  const toggle = (groupId: string, checked: boolean) => {
    if (!onChange) {
      return;
    }
    onChange(checked ? [...value, groupId] : value.filter((id) => id !== groupId));
  };

  return (
    <ul role="group" aria-label="Grup akses" aria-describedby={describedBy} className="mt-2 grid gap-2 sm:grid-cols-2">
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
                className="size-4 accent-brand-green-dark"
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
