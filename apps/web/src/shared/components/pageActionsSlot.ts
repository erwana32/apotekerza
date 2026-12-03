import { createContext } from "react";

/**
 * The header of a form stays at the top of the window while the form scrolls, so
 * the title, Batal and Simpan, and the tabs (Produk) are always in view. A form
 * without tabs (Kontak, Aturan pajak, Pengguna, Grup akses, Perusahaan, Ubah kata
 * sandi) has nothing to put at the left of its Batal and Simpan bar, so the
 * buttons go into the title row of the page instead of a bar of their own
 * (docs/design-system.md, "Toolbar"). The shell holds the place: `PageHeader`
 * registers its actions area as the `slot`, `FormToolbar` draws its buttons into
 * it, and tells `PageHeader` (`toolbarActive`) to stay at the top of the window
 * while the form scrolls. Outside the shell the slot is empty and `FormToolbar`
 * keeps its own bar, so a bare render still works. The tabs of a form go into a
 * second row of the header (`tabsSlot`). On a phone the buttons of every
 * form are in a bar at the bottom of the screen, where a thumb reaches them.
 */
export type PageActionsSlot = {
  slot: HTMLElement | null;
  setSlot: (element: HTMLElement | null) => void;
  /** The row under the title where the tabs of a form go. */
  tabsSlot: HTMLElement | null;
  setTabsSlot: (element: HTMLElement | null) => void;
  /** The tabs of a form are in the header: it has no padding under them and no gap above. */
  tabsActive: boolean;
  setTabsActive: (active: boolean) => void;
  toolbarActive: boolean;
  setToolbarActive: (active: boolean) => void;
  /** A form draws its buttons in a bar at the bottom of a phone screen; the page leaves room for it. */
  phoneBar: boolean;
  setPhoneBar: (active: boolean) => void;
};

export const PageActionsSlotContext = createContext<PageActionsSlot>({
  slot: null,
  setSlot: () => undefined,
  tabsSlot: null,
  setTabsSlot: () => undefined,
  tabsActive: false,
  setTabsActive: () => undefined,
  toolbarActive: false,
  setToolbarActive: () => undefined,
  phoneBar: false,
  setPhoneBar: () => undefined,
});
