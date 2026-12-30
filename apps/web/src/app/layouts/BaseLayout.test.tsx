import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PageHeader } from "@/shared/components/PageHeader";

import { BaseLayout } from "./BaseLayout";

const auth = vi.hoisted(() => ({
  user: { displayName: "Admin Utama", username: "admin" },
  // Typed with a parameter so a test can swap in a permission rule.
  hasPermission: (() => true) as (permission: string) => boolean,
  logout: { mutateAsync: vi.fn().mockResolvedValue(undefined), isPending: false },
}));

// The footer reads the server version; it has its own test (SidebarVersion.test.tsx).
vi.mock("./SidebarVersion", () => ({ SidebarVersion: () => <footer>Versi dev</footer> }));
vi.mock("@/shared/auth/AuthProvider", () => ({ useAuth: () => auth }));
vi.mock("@/features/identity/me/hooks/useChangeOwnPassword", () => ({
  useChangeOwnPassword: () => ({ mutateAsync: vi.fn() }),
}));

function renderLayout(initialPath = "/masterdata/products") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route element={<BaseLayout />}>
          <Route path="/" element={<p>Halaman beranda</p>} />
          <Route path="/masterdata/products" element={<p>Daftar produk</p>} />
          <Route path="/masterdata/contacts" element={<p>Daftar kontak</p>} />
          <Route path="/identity/users" element={<p>Daftar pengguna</p>} />
          <Route path="/identity/users/new" element={<PageHeader title="Pengguna baru" back={{ to: "/identity/users", label: "Pengguna" }} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("BaseLayout", () => {
  beforeEach(() => {
    window.localStorage.clear();
    auth.hasPermission = () => true;
  });

  it("opens the group of the current route, marks its active item, and keeps the others closed", () => {
    renderLayout();
    const produk = screen.getByRole("link", { name: "Produk" });
    expect(produk).toHaveAttribute("aria-current", "page");
    expect(produk).toHaveClass("bg-brand-blue-tint", "font-semibold", "text-brand-blue-dark");

    // Dashboard is a group like the others, so its screen is not on show until it is opened.
    expect(screen.getByRole("button", { name: "Master Data" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("button", { name: "Identitas" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("link", { name: "Ringkasan" })).not.toBeInTheDocument();
  });

  it("lets every group be open at the same time", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole("button", { name: "Dashboard" }));
    await user.click(screen.getByRole("button", { name: "Identitas" }));

    expect(screen.getByRole("link", { name: "Ringkasan" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengguna" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Produk" })).toBeInTheDocument();
    for (const name of ["Dashboard", "Identitas", "Master Data"]) {
      expect(screen.getByRole("button", { name })).toHaveAttribute("aria-expanded", "true");
    }
  });

  it("opens and closes a group by its heading without leaving the screen", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole("button", { name: "Identitas" }));
    expect(screen.getByText("Daftar produk")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengguna" })).not.toHaveAttribute("aria-current");

    await user.click(screen.getByRole("button", { name: "Master Data" }));
    expect(screen.queryByRole("link", { name: "Produk" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Pengguna" })).toBeInTheDocument();
  });

  it("uses a light frame with the company colours as accents, not a blue slab", () => {
    renderLayout();
    const aside = screen.getByRole("complementary", { name: "Kerangka aplikasi" });
    expect(aside).toHaveClass("bg-surface");
    expect(aside).not.toHaveClass("bg-brand-blue-dark");
    // The logo is shown as it is, not inside a white circle.
    expect(screen.getByRole("img", { name: "Apotek Erza" }).parentElement).not.toHaveClass("bg-white");
  });

  it("collapses to a 72 px icon rail with tooltips", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole("button", { name: "Perkecil sidebar" }));

    const aside = screen.getByRole("complementary", { name: "Kerangka aplikasi" });
    // The column is 72 px (and animates to it); the content inside has the fixed width of the rail.
    expect(aside.parentElement).toHaveClass("md:grid-cols-[4.5rem_1fr]", "md:transition-[grid-template-columns]");
    expect(aside.firstElementChild).toHaveClass("md:w-18");
    expect(screen.getByRole("button", { name: "Perbesar sidebar" })).toBeInTheDocument();

    // The rail has one icon per group; the screens of a group are in the flyout of its icon.
    expect(screen.queryByRole("link", { name: "Produk" })).not.toBeInTheDocument();
    const masterData = screen.getByRole("button", { name: "Master Data" });
    expect(masterData).toHaveAttribute("aria-current", "true");

    // The account lives in the top bar, not in the rail.
    expect(screen.queryByRole("button", { name: "Keluar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Admin Utama/ })).toBeInTheDocument();
  });

  it("opens a flyout with the screens of a group when its rail icon is pointed at, as in KebunPRO", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("apotekerza.sidebar.collapsed", "true");
    renderLayout();

    await user.hover(screen.getByRole("button", { name: "Identitas" }));
    const flyout = await screen.findByRole("group", { name: "Identitas" });
    expect(within(flyout).getByRole("link", { name: "Pengguna" })).toHaveAttribute("href", "/identity/users");
    expect(within(flyout).queryByRole("link", { name: "Produk" })).not.toBeInTheDocument();
    // The sidebar stays narrow.
    expect(screen.getByRole("button", { name: "Perbesar sidebar" })).toBeInTheDocument();
  });

  it("opens the flyout from the keyboard, picks a screen, and closes it with Escape or a choice", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem("apotekerza.sidebar.collapsed", "true");
    renderLayout();

    const icon = screen.getByRole("button", { name: "Master Data" });
    icon.focus();
    await user.keyboard("{Enter}");
    expect(icon).toHaveAttribute("aria-expanded", "true");
    expect(within(screen.getByRole("group", { name: "Master Data" })).getByRole("link", { name: "Produk" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group", { name: "Master Data" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Identitas" }));
    await user.click(within(screen.getByRole("group", { name: "Identitas" })).getByRole("link", { name: "Pengguna" }));
    expect(screen.getByText("Daftar pengguna")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Identitas" })).not.toBeInTheDocument();
  });

  it("gives the main menu an icon and the screens inside it none", () => {
    renderLayout();
    const group = screen.getByRole("button", { name: "Master Data" });
    expect(group.querySelectorAll("svg")).toHaveLength(2); // the group icon and the chevron
    expect(screen.getByRole("link", { name: "Produk" }).querySelector("svg")).toBeNull();
  });

  it("keeps the toggle in the top bar, in the same place, whether the sidebar is wide or narrow", async () => {
    const user = userEvent.setup();
    renderLayout();
    const bar = screen.getByRole("banner", { name: "Bilah atas" });
    expect(within(bar).getByRole("button", { name: "Perkecil sidebar" })).toBeInTheDocument();
    await user.click(within(bar).getByRole("button", { name: "Perkecil sidebar" }));

    // The same button, now offering to widen; it did not move to the sidebar.
    expect(within(bar).getByRole("button", { name: "Perbesar sidebar" })).toBeInTheDocument();
    const aside = screen.getByRole("complementary", { name: "Kerangka aplikasi" });
    expect(within(aside).queryByRole("button", { name: /sidebar/ })).not.toBeInTheDocument();
  });

  it("starts collapsed when the browser remembers that state", () => {
    window.localStorage.setItem("apotekerza.sidebar.collapsed", "true");
    renderLayout();
    expect(screen.getByRole("button", { name: "Perbesar sidebar" })).toBeInTheDocument();
  });
});

describe("BaseLayout top bar", () => {
  beforeEach(() => {
    window.localStorage.clear();
    auth.hasPermission = () => true;
    auth.logout.mutateAsync.mockClear();
  });

  it("shows where the user is: the group and the screen", () => {
    renderLayout();
    const bar = screen.getByRole("banner", { name: "Bilah atas" });
    const position = within(bar).getByRole("navigation", { name: "Posisi layar" });
    expect(position).toHaveTextContent("Master Data");
    expect(within(position).getByText("Produk")).toHaveAttribute("aria-current", "page");
  });

  it("makes the crumbs links: the group opens its first screen, the screen opens its list", async () => {
    const user = userEvent.setup();
    renderLayout("/identity/users/new");
    const position = screen.getByRole("navigation", { name: "Posisi layar" });

    // On a sub-screen the screen crumb is a link back to the list, and the screen's own title is the current page.
    const list = within(position).getByRole("link", { name: "Pengguna" });
    expect(list).toHaveAttribute("href", "/identity/users");
    expect(within(position).getByText("Pengguna baru")).toHaveAttribute("aria-current", "page");
    expect(within(position).getByRole("link", { name: "Identitas" })).toHaveAttribute("href", "/identity/users");

    await user.click(list);
    expect(screen.getByText("Daftar pengguna")).toBeInTheDocument();
    // On the list itself the last crumb is the current page and no longer a link.
    expect(within(position).queryByRole("link", { name: "Pengguna" })).not.toBeInTheDocument();
    expect(within(position).getByText("Pengguna")).toHaveAttribute("aria-current", "page");
  });

  it("ends the crumbs at the open screen, and never repeats a word", () => {
    renderLayout("/identity/users/new");
    const position = screen.getByRole("navigation", { name: "Posisi layar" });
    expect(position.textContent?.replace(/\s+/g, " ")).toBe("Identitas/Pengguna/Pengguna baru");

    // On the list the title is the menu label, so no third crumb is added.
    renderLayout("/identity/users");
    const lists = screen.getAllByRole("navigation", { name: "Posisi layar" });
    expect(lists[lists.length - 1]).toHaveTextContent(/^Identitas\/Pengguna$/);
  });

  it("follows a sub-screen of the same menu entry", () => {
    renderLayout("/identity/users");
    const position = screen.getByRole("navigation", { name: "Posisi layar" });
    expect(position).toHaveTextContent("Identitas");
    expect(position).toHaveTextContent("Pengguna");
  });

  it("keeps the account out of the sidebar and opens it from the top bar", async () => {
    const user = userEvent.setup();
    renderLayout();
    const sidebar = screen.getByRole("complementary", { name: "Kerangka aplikasi" });
    expect(within(sidebar).queryByRole("button", { name: "Keluar" })).not.toBeInTheDocument();

    expect(screen.queryByRole("button", { name: "Keluar" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Admin Utama/ }));
    const panel = screen.getByRole("group", { name: "Akun" });
    expect(within(panel).getByText("admin")).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Ubah kata sandi" })).toBeInTheDocument();
    expect(within(panel).getByRole("button", { name: "Keluar" })).toBeInTheDocument();
  });

  it("opens the password change as a dialog over the page, and gives the focus back to the account button", async () => {
    const user = userEvent.setup();
    renderLayout();
    const account = screen.getByRole("button", { name: /Admin Utama/ });
    await user.click(account);
    await user.click(within(screen.getByRole("group", { name: "Akun" })).getByRole("button", { name: "Ubah kata sandi" }));

    const dialog = screen.getByRole("dialog", { name: "Ubah kata sandi" });
    expect(screen.queryByRole("group", { name: "Akun" })).not.toBeInTheDocument();
    expect(screen.getByText("Daftar produk")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(account).toHaveFocus();
  });

  it("closes with Escape and gives the focus back to the button", async () => {
    const user = userEvent.setup();
    renderLayout();
    const button = screen.getByRole("button", { name: /Admin Utama/ });
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();
    expect(screen.queryByRole("group", { name: "Akun" })).not.toBeInTheDocument();
  });

  it("closes on a click outside and when another screen is chosen", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.click(screen.getByRole("button", { name: /Admin Utama/ }));
    await user.click(screen.getByText("Daftar produk"));
    expect(screen.queryByRole("group", { name: "Akun" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Admin Utama/ }));
    await user.click(screen.getByRole("button", { name: "Identitas" }));
    await user.click(screen.getByRole("link", { name: "Pengguna" }));
    expect(screen.queryByRole("group", { name: "Akun" })).not.toBeInTheDocument();
  });

  it("hides Ubah kata sandi without id.session.write", async () => {
    const user = userEvent.setup();
    auth.hasPermission = (permission: string) => permission !== "id.session.write";
    renderLayout();
    await user.click(screen.getByRole("button", { name: /Admin Utama/ }));
    expect(screen.queryByRole("link", { name: "Ubah kata sandi" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keluar" })).toBeInTheDocument();
  });

  it("logs out and goes to the login page, even if the server call fails", async () => {
    const user = userEvent.setup();
    auth.logout.mutateAsync.mockRejectedValueOnce(new Error("offline"));
    render(
      <MemoryRouter initialEntries={["/masterdata/products"]}>
        <Routes>
          <Route element={<BaseLayout />}>
            <Route path="/masterdata/products" element={<p>Daftar produk</p>} />
          </Route>
          <Route path="/login" element={<p>Halaman masuk</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("button", { name: /Admin Utama/ }));
    await user.click(screen.getByRole("button", { name: "Keluar" }));

    expect(auth.logout.mutateAsync).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Halaman masuk")).toBeInTheDocument();
  });
});

describe("BaseLayout on a phone", () => {
  const original = window.matchMedia;

  beforeEach(() => {
    // Below 768 px: the media query "(min-width: 768px)" does not match.
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    window.matchMedia = original;
  });

  it("shows only a bar with a menu button until the menu is opened", async () => {
    const user = userEvent.setup();
    renderLayout();

    expect(screen.queryByRole("link", { name: "Produk" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Perkecil sidebar" })).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Buka menu" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Tutup menu" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Produk" })).toBeInTheDocument();
    // The phone menu is only the menu; the account is its own button in the bar.
    expect(screen.queryByRole("button", { name: "Keluar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Admin Utama/ })).toBeInTheDocument();
  });

  it("always shows the full menu on a phone, even if the desktop rail is remembered", async () => {
    window.localStorage.setItem("apotekerza.sidebar.collapsed", "true");
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole("button", { name: "Buka menu" }));
    expect(screen.getByRole("button", { name: "Master Data" })).toBeInTheDocument();
    expect(screen.getByText("Apotek Erza")).toBeInTheDocument();
  });

  it("closes the menu when a screen is chosen and with Escape", async () => {
    const user = userEvent.setup();
    renderLayout();

    await user.click(screen.getByRole("button", { name: "Buka menu" }));
    await user.click(screen.getByRole("button", { name: "Identitas" }));
    await user.click(screen.getByRole("link", { name: "Pengguna" }));
    expect(screen.getByText("Daftar pengguna")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Pengguna" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Buka menu" }));
    expect(screen.getByRole("link", { name: "Produk" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("link", { name: "Produk" })).not.toBeInTheDocument();
  });
});

