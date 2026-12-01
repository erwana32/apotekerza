/**
 * Every route path in one nested object (docs/conventions/naming.md §4).
 *
 * Components never write a path as a string literal: they call
 * `PATHS.identity.users.detail(userId)`. A module adds its own branch here and
 * its route tree in `features/<module>/routes.tsx`.
 *
 * The paths follow the naming convention: plural kebab-case resource, `new`
 * (never `create`), and `:<entity>Id` (never `:id`).
 */
export const PATHS = {
  home: "/",
  login: "/login",
  identity: {
    users: {
      list: "/identity/users",
      create: "/identity/users/new",
      detail: (userId: string) => `/identity/users/${userId}`,
      edit: (userId: string) => `/identity/users/${userId}/edit`,
    },
    accessGroups: {
      list: "/identity/access-groups",
      create: "/identity/access-groups/new",
      detail: (accessGroupId: string) => `/identity/access-groups/${accessGroupId}`,
      edit: (accessGroupId: string) => `/identity/access-groups/${accessGroupId}/edit`,
    },
    me: {
      password: "/identity/me/password",
    },
  },
} as const;
