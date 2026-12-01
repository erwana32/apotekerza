import { formatNumber } from "@/shared/format";

/**
 * groupLabel renders a user's groups as names when every id is known, and as a
 * count otherwise. A signed-in viewer may lack `identity.group.read`, and then
 * the names are not loaded at all: showing "2 grup" is honest, while showing a
 * wall of UUIDs is not.
 */
export function groupLabel(groupIds: string[], groupNames: Record<string, string>): string {
  if (groupIds.length === 0) {
    return "—";
  }
  const names = groupIds.map((id) => groupNames[id]).filter(Boolean);
  if (names.length === groupIds.length) {
    return names.join(", ");
  }
  return `${formatNumber(groupIds.length)} grup`;
}

/** groupNameMap indexes loaded groups by id for the history panel and labels. */
export function groupNameMap(groups: { id: string; name: string }[]): Record<string, string> {
  return Object.fromEntries(groups.map((group) => [group.id, group.name]));
}
