import { expect, test, type Page } from "@playwright/test";

/**
 * The end-to-end check of the identity screens against the REAL dev stack
 * (`make dev-up`): a group with one ordinary permission, a user in it, and the
 * menu and guard that user sees.
 *
 * Credentials come from the environment and are never committed or printed:
 * `E2E_USERNAME` and `E2E_PASSWORD` must belong to an existing Administrator.
 * Without them, or without a dev stack behind the /api proxy, the test skips
 * with a clear message instead of failing.
 *
 * Names carry a timestamp because the audit log is append-only: a second run
 * must not collide with the first. The created user is deactivated at the end
 * so it can never sign in again.
 */
const username = process.env.E2E_USERNAME;
const password = process.env.E2E_PASSWORD;

const suffix = Date.now().toString(36);
const groupName = `E2E Baca Pengguna ${suffix}`;
const newUsername = `e2e.read.${suffix}`;
const newDisplayName = `E2E Baca ${suffix}`;
// Only this test knows it; it is never printed. The user is deactivated at the
// end, so the password does not outlive the run.
const newPassword = `Rahasia-${suffix}-9`;

async function signIn(page: Page, user: string, pass: string) {
  await page.goto("/login");
  await page.getByLabel("Nama pengguna").fill(user);
  await page.getByLabel("Kata sandi").fill(pass);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByRole("heading", { name: "Ringkasan" })).toBeVisible();
}

test.describe("identity screens", () => {
  test.skip(
    !username || !password,
    "Set E2E_USERNAME dan E2E_PASSWORD (akun Administrator) untuk menjalankan uji ini.",
  );

  test("a group grants only its own menu and blocks other screens", async ({
    browser,
    page,
    request,
  }) => {
    const health = await request.get("/api/v1/health");
    // An empty 200 is a proxy that did not reach the backend, so the body is checked too.
    test.skip(
      !health.ok() || !(await health.text()).includes('"ok"'),
      "Dev stack tidak menjawab GET /api/v1/health melalui proxy (jalankan make dev-up).",
    );

    let createdUserId = "";

    try {
      await signIn(page, username as string, password as string);

      // 1. A group with exactly one ordinary permission.
      await page.goto("/identity/access-groups/new");
      await page.getByLabel("Nama grup").fill(groupName);
      await page
        .getByRole("checkbox", { name: /id\.user\.read/ })
        .check();
      await page.getByRole("button", { name: "Simpan" }).click();
      await expect(page.getByRole("status").filter({ hasText: groupName })).toBeVisible();

      // 2. A user in that group.
      await page.goto("/identity/users/new");
      await page.getByLabel("Nama pengguna").fill(newUsername);
      await page.getByLabel("Nama tampilan").fill(newDisplayName);
      await page.getByLabel("Kata sandi", { exact: true }).fill(newPassword);
      await page.getByLabel("Konfirmasi kata sandi").fill(newPassword);
      const groupCheckbox = page.getByRole("checkbox", { name: groupName });
      await expect(groupCheckbox).toBeVisible();
      await groupCheckbox.check();
      // The form returns to the list, so the id is read from the server's answer.
      const created = page.waitForResponse(
        (response) =>
          response.request().method() === "POST" && response.url().endsWith("/api/v1/id/users"),
      );
      await page.getByRole("button", { name: "Simpan" }).click();
      createdUserId = ((await (await created).json()) as { id: string }).id;
      expect(createdUserId, "the new user has an id").toBeTruthy();
      await expect(page.getByRole("status").filter({ hasText: newDisplayName })).toBeVisible();

      // 3. The new user signs in in a fresh browser: no shared cookie.
      const memberContext = await browser.newContext();
      try {
        const memberPage = await memberContext.newPage();
        await signIn(memberPage, newUsername, newPassword);

        const menu = memberPage.getByRole("navigation", { name: "Menu utama" });
        // Groups are closed until opened; only the one of the current screen starts open.
        await expect(menu.getByRole("link", { name: "Ringkasan" })).toBeVisible();
        await menu.getByRole("button", { name: "Identitas" }).click();
        await expect(menu.getByRole("link", { name: "Pengguna" })).toBeVisible();
        await expect(menu.getByRole("link", { name: "Grup akses" })).toHaveCount(0);
        await expect(menu.getByRole("button", { name: "Master Data" })).toHaveCount(0);

        // A screen the group does not grant shows the no-access page, not data.
        await memberPage.goto("/identity/access-groups");
        await expect(
          memberPage.getByRole("heading", { name: "Tidak punya akses" }),
        ).toBeVisible();
      } finally {
        await memberContext.close();
      }
    } finally {
      // 4. Deactivate the created user, whatever happened above, so the account
      // cannot sign in later. Existing accounts are never touched.
      if (createdUserId) {
        await page.goto(`/identity/users/${createdUserId}/edit`);
        // The switch's checkbox is visually hidden; a person clicks its label.
        const active = page.getByRole("switch", { name: "Aktif" });
        await page.getByText("Aktif", { exact: true }).click();
        await expect(active).not.toBeChecked();
        await page.getByRole("button", { name: "Simpan perubahan" }).click();
        await expect(page.getByRole("status").filter({ hasText: newDisplayName })).toBeVisible();
        await page.goto(`/identity/users/${createdUserId}`);
        await expect(page.getByText("Nonaktif", { exact: true }).first()).toBeVisible();
      }
    }
  });
});
