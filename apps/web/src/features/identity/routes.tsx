import { Users, UsersRound } from "lucide-react";

import { AccessGroupCreatePage } from "@/features/identity/accessGroups/pages/AccessGroupCreatePage";
import { AccessGroupDetailPage } from "@/features/identity/accessGroups/pages/AccessGroupDetailPage";
import { AccessGroupEditPage } from "@/features/identity/accessGroups/pages/AccessGroupEditPage";
import { AccessGroupListPage } from "@/features/identity/accessGroups/pages/AccessGroupListPage";
import { ChangeOwnPasswordPage } from "@/features/identity/me/pages/ChangeOwnPasswordPage";
import { UserCreatePage } from "@/features/identity/users/pages/UserCreatePage";
import { UserDetailPage } from "@/features/identity/users/pages/UserDetailPage";
import { UserEditPage } from "@/features/identity/users/pages/UserEditPage";
import { UserListPage } from "@/features/identity/users/pages/UserListPage";
import { PATHS } from "@/paths";
import type { AppRoute } from "@/shared/routes";

/**
 * The identity route tree, one entry per screen (apps/web/AGENTS.md).
 *
 * The list routes carry `menu`, so the sidebar is derived from this tree and
 * filtered by permission. The forms and detail routes are declared here too so
 * the path scheme and the guard are complete from one place.
 */
export const identityRoutes: AppRoute[] = [
  {
    path: PATHS.identity.users.list,
    title: "Pengguna",
    permission: "identity.user.read",
    element: <UserListPage />,
    menu: { group: "Identitas", label: "Pengguna", icon: Users },
  },
  {
    path: PATHS.identity.users.create,
    title: "Pengguna baru",
    permission: "identity.user.write",
    element: <UserCreatePage />,
  },
  {
    path: PATHS.identity.users.detail(":userId"),
    title: "Detail pengguna",
    permission: "identity.user.read",
    element: <UserDetailPage />,
  },
  {
    path: PATHS.identity.users.edit(":userId"),
    title: "Ubah pengguna",
    permission: "identity.user.write",
    element: <UserEditPage />,
  },
  {
    path: PATHS.identity.accessGroups.list,
    title: "Grup akses",
    permission: "identity.group.read",
    element: <AccessGroupListPage />,
    menu: { group: "Identitas", label: "Grup akses", icon: UsersRound },
  },
  {
    path: PATHS.identity.accessGroups.create,
    title: "Grup akses baru",
    permission: "identity.group.write",
    element: <AccessGroupCreatePage />,
  },
  {
    path: PATHS.identity.accessGroups.detail(":accessGroupId"),
    title: "Detail grup akses",
    permission: "identity.group.read",
    element: <AccessGroupDetailPage />,
  },
  {
    path: PATHS.identity.accessGroups.edit(":accessGroupId"),
    title: "Ubah grup akses",
    permission: "identity.group.write",
    element: <AccessGroupEditPage />,
  },
  {
    path: PATHS.identity.me.password,
    title: "Ubah kata sandi",
    permission: "identity.session.write",
    element: <ChangeOwnPasswordPage />,
  },
];
