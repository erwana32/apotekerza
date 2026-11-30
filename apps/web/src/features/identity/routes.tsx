import { Users, UsersRound } from "lucide-react";

import { PATHS } from "@/paths";
import { PlaceholderPage } from "@/shared/components/PlaceholderPage";
import type { AppRoute } from "@/shared/routes";

/**
 * The identity route tree, one entry per screen (apps/web/AGENTS.md).
 *
 * The list routes carry `menu`, so the sidebar is derived from this tree and
 * filtered by permission. The forms and detail routes are declared now so the
 * path scheme and the guard are complete; Prompt 1.3c replaces the placeholder
 * elements with the real screens.
 */
export const identityRoutes: AppRoute[] = [
  {
    path: PATHS.identity.users.list,
    title: "Pengguna",
    permission: "identity.user.read",
    element: <PlaceholderPage title="Pengguna" description="Daftar pengguna apotek." />,
    menu: { group: "Identitas", label: "Pengguna", icon: Users },
  },
  {
    path: PATHS.identity.users.create,
    title: "Pengguna Baru",
    permission: "identity.user.write",
    element: <PlaceholderPage title="Pengguna Baru" />,
  },
  {
    path: PATHS.identity.users.detail(":userId"),
    title: "Detail Pengguna",
    permission: "identity.user.read",
    element: <PlaceholderPage title="Detail Pengguna" />,
  },
  {
    path: PATHS.identity.users.edit(":userId"),
    title: "Ubah Pengguna",
    permission: "identity.user.write",
    element: <PlaceholderPage title="Ubah Pengguna" />,
  },
  {
    path: PATHS.identity.accessGroups.list,
    title: "Grup Akses",
    permission: "identity.group.read",
    element: <PlaceholderPage title="Grup Akses" description="Daftar grup akses." />,
    menu: { group: "Identitas", label: "Grup Akses", icon: UsersRound },
  },
  {
    path: PATHS.identity.accessGroups.create,
    title: "Grup Akses Baru",
    permission: "identity.group.write",
    element: <PlaceholderPage title="Grup Akses Baru" />,
  },
  {
    path: PATHS.identity.accessGroups.detail(":accessGroupId"),
    title: "Detail Grup Akses",
    permission: "identity.group.read",
    element: <PlaceholderPage title="Detail Grup Akses" />,
  },
  {
    path: PATHS.identity.accessGroups.edit(":accessGroupId"),
    title: "Ubah Grup Akses",
    permission: "identity.group.write",
    element: <PlaceholderPage title="Ubah Grup Akses" />,
  },
];
