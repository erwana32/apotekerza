import { ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";

import { cn } from "@/shared/cn";
import { Badge } from "@/shared/ui/Badge";
import { Button } from "@/shared/ui/Button";
import { FieldHint } from "@/shared/ui/FieldMessage";
import { Label } from "@/shared/ui/Label";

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
  /** One short note shown at the top of the same box as the permissions. */
  intro?: ReactNode;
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

/**
 * PermissionWarning is the one-line marker of an Administrator-equivalent
 * permission: the "Hak tinggi" badge and a short sentence, on the same line as
 * the permission when there is room. It is outside the label, so it does not
 * become part of the checkbox's name, and the checkbox points at it with
 * `aria-describedby`.
 */
function PermissionWarning({ id, text }: { id: string; text: string }) {
  return (
    <span id={id} className="inline-flex items-center gap-1.5 text-xs">
      <Badge tone="warning" className="shrink-0">
        Hak tinggi
      </Badge>
      <span className="text-warning">{text}</span>
    </span>
  );
}

/**
 * PermissionChecklist is the permission picker of the access group form, in one
 * box: the note on top, then one section per module that opens and closes
 * (all open at first, with "Tutup semua" and "Buka semua"), each section
 * grouped by resource and action. A section header says how many of its
 * permissions are granted and marks a granted "Hak tinggi" permission even when
 * the section is closed. An Administrator-equivalent permission shows its short
 * warning beside its name, whether or not the box is ticked, so the decision is
 * informed.
 */
export function PermissionChecklist({
  permissions,
  value,
  onChange,
  readOnly = false,
  intro,
}: PermissionChecklistProps) {
  const groups = groupPermissions(permissions);
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const toggle = (code: string) => {
    if (!onChange) {
      return;
    }
    onChange(value.includes(code) ? value.filter((item) => item !== code) : [...value, code]);
  };

  const toggleModule = (module: string) =>
    setClosed((current) => {
      const next = new Set(current);
      if (next.has(module)) {
        next.delete(module);
      } else {
        next.add(module);
      }
      return next;
    });

  const anyClosed = closed.size > 0;
  const toggleAll = () =>
    setClosed(anyClosed ? new Set() : new Set(groups.map((group) => group.module)));

  return (
    <div className="rounded-lg border border-line">
      <div className="flex items-start justify-between gap-3 border-b border-line bg-surface-muted px-3 py-2">
        {intro ? <FieldHint className="mt-0">{intro}</FieldHint> : <span />}
        <Button variant="ghost" size="sm" className="shrink-0" onClick={toggleAll}>
          {anyClosed ? "Buka semua" : "Tutup semua"}
        </Button>
      </div>

      <div className="divide-y divide-line">
        {groups.map((module) => {
          const codes = module.resources.flatMap((resource) =>
            resource.actions.map((entry) => entry.code),
          );
          const granted = codes.filter((code) => value.includes(code));
          const grantedHigh = granted.some((code) => warningForPermission(code));
          const open = !closed.has(module.module);
          const panelId = `permission-module-${module.module}`;
          return (
            <section key={module.module}>
              <h3>
                <button
                  type="button"
                  onClick={() => toggleModule(module.module)}
                  aria-expanded={open}
                  aria-controls={open ? panelId : undefined}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-brand-pink-tint"
                >
                  <ChevronDown
                    className={cn("size-4 shrink-0 text-ink-muted transition-transform", !open && "-rotate-90")}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-semibold text-ink">{module.module}</span>
                  <span className="text-xs text-ink-muted">
                    {granted.length} dari {codes.length} diberikan
                  </span>
                  {grantedHigh && (
                    <Badge tone="warning" className="ml-auto">
                      Hak tinggi
                    </Badge>
                  )}
                </button>
              </h3>
              {open && (
                <div id={panelId} className="space-y-3 px-3 pt-1 pb-3">
                  {module.resources.map((resource) => (
                    <div key={`${module.module}.${resource.resource}`}>
                      <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">
                        {resource.resource || "lainnya"}
                      </p>
                      <ul className="mt-1 space-y-1.5">
                        {resource.actions.map(({ action, code }) => {
                          const warning = warningForPermission(code);
                          const checkboxId = `permission-${objectId(code)}`;
                          const warningId = `permission-warning-${objectId(code)}`;
                          const checked = value.includes(code);

                          if (readOnly) {
                            return (
                              <li key={code} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "text-sm font-semibold",
                                    checked ? "text-brand-green-dark" : "text-ink-muted",
                                  )}
                                >
                                  {checked ? "✓" : "—"}
                                </span>
                                <span className="sr-only">{checked ? "Diberikan: " : "Tidak diberikan: "}</span>
                                <p className="text-sm text-ink">
                                  <span className="font-medium">{actionLabel(action)}</span>{" "}
                                  <code className="text-xs text-ink-muted">{code}</code>
                                </p>
                                {warning && <PermissionWarning id={warningId} text={warning} />}
                              </li>
                            );
                          }

                          return (
                            <li key={code} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <input
                                id={checkboxId}
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggle(code)}
                                aria-describedby={warning ? warningId : undefined}
                                className="size-4 accent-brand-green-dark"
                              />
                              <Label htmlFor={checkboxId} className="font-normal">
                                <span className="font-medium">{actionLabel(action)}</span>{" "}
                                <code className="text-xs text-ink-muted">{code}</code>
                              </Label>
                              {warning && <PermissionWarning id={warningId} text={warning} />}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
