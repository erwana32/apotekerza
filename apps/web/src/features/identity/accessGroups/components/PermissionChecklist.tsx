import { Badge } from "@/shared/ui/Badge";
import { Label } from "@/shared/ui/Label";
import { cn } from "@/shared/cn";

import { warningForPermission } from "../permissionWarnings";

export type PermissionChecklistProps = {
  /** Every permission from `ListPermissions`. */
  permissions: string[];
  /** The permission codes currently granted. */
  value: string[];
  /** Called with the next granted set; omit in read-only mode. */
  onChange?: (permissions: string[]) => void;
  /** Shows the granted permissions without editable checkboxes. */
  readOnly?: boolean;
};

type ActionEntry = { action: string; code: string };
type ResourceGroup = { resource: string; actions: ActionEntry[] };
type ModuleGroup = { module: string; resources: ResourceGroup[] };

const ACTION_LABELS: Record<string, string> = {
  read: "Lihat",
  write: "Ubah",
  create: "Buat",
  update: "Perbarui",
  delete: "Hapus",
  void: "Batalkan",
  confirm: "Konfirmasi",
  post: "Posting",
  override_batch: "Timpa batch",
};

function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** objectId turns a permission code into a safe HTML id fragment. */
function objectId(code: string): string {
  return code.replaceAll(".", "-");
}

/**
 * groupPermissions turns the flat registry into module -> resource -> action,
 * sorted so the checklist is stable between visits.
 */
export function groupPermissions(permissions: string[]): ModuleGroup[] {
  const tree = new Map<string, Map<string, Map<string, string>>>();

  for (const code of [...new Set(permissions)].sort()) {
    const parts = code.split(".");
    const module = parts[0] ?? code;
    const resource = parts[1] ?? "";
    const action = parts.slice(2).join(".") || "akses";

    if (!tree.has(module)) {
      tree.set(module, new Map());
    }
    const resources = tree.get(module) as Map<string, Map<string, string>>;
    if (!resources.has(resource)) {
      resources.set(resource, new Map());
    }
    resources.get(resource)?.set(action, code);
  }

  return [...tree.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, resources]) => ({
      module,
      resources: [...resources.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([resource, actions]) => ({
          resource,
          actions: [...actions.entries()]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([action, code]) => ({ action, code })),
        })),
    }));
}

function PermissionWarning({ id, text }: { id: string; text: string }) {
  return (
    <div
      id={id}
      className="mt-1 flex items-start gap-2 rounded-md border border-brand-pink/30 bg-brand-pink/5 px-2 py-1"
    >
      <Badge tone="accent" className="shrink-0">
        Hak tinggi
      </Badge>
      <p className="text-xs text-brand-pink-dark">{text}</p>
    </div>
  );
}

/**
 * PermissionChecklist is the permission picker of the access group form,
 * grouped by module, resource, and action. A permission with an
 * Administrator-equivalent warning shows it under the label, whether or not the
 * box is ticked, so the decision is informed.
 */
export function PermissionChecklist({
  permissions,
  value,
  onChange,
  readOnly = false,
}: PermissionChecklistProps) {
  const groups = groupPermissions(permissions);

  const toggle = (code: string) => {
    if (!onChange) {
      return;
    }
    onChange(value.includes(code) ? value.filter((item) => item !== code) : [...value, code]);
  };

  return (
    <div className="space-y-4">
      {groups.map((module) => (
        <fieldset key={module.module} className="rounded-md border border-line px-3 py-2">
          <legend className="px-1 text-sm font-semibold text-ink">{module.module}</legend>
          <div className="space-y-3">
            {module.resources.map((resource) => (
              <div key={`${module.module}.${resource.resource}`}>
                <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                  {resource.resource || "lainnya"}
                </p>
                <ul className="mt-1 space-y-2">
                  {resource.actions.map(({ action, code }) => {
                    const warning = warningForPermission(code);
                    const checkboxId = `permission-${objectId(code)}`;
                    const warningId = `permission-warning-${objectId(code)}`;
                    const checked = value.includes(code);

                    if (readOnly) {
                      return (
                        <li key={code} className="flex items-start gap-2">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "mt-0.5 text-sm font-semibold",
                              checked ? "text-brand-green-dark" : "text-ink-muted",
                            )}
                          >
                            {checked ? "✓" : "—"}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm text-ink">
                              <span className="font-medium">{actionLabel(action)}</span>{" "}
                              <code className="text-xs text-ink-muted">{code}</code>
                            </p>
                            {warning && <PermissionWarning id={warningId} text={warning} />}
                          </div>
                        </li>
                      );
                    }

                    return (
                      <li key={code}>
                        <div className="flex items-start gap-2">
                          <input
                            id={checkboxId}
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggle(code)}
                            aria-describedby={warning ? warningId : undefined}
                            className="mt-1 size-4 accent-brand-blue-dark"
                          />
                          <div className="min-w-0">
                            <Label htmlFor={checkboxId} className="font-normal">
                              <span className="font-medium">{actionLabel(action)}</span>{" "}
                              <code className="text-xs text-ink-muted">{code}</code>
                            </Label>
                            {warning && <PermissionWarning id={warningId} text={warning} />}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
