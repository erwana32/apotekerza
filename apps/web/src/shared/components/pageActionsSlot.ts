import { createContext } from "react";

/**
 * A form without tabs (Kontak, Aturan pajak, Pengguna, Grup akses, Perusahaan,
 * Ubah kata sandi) has nothing to put at the left of its Batal and Simpan bar, so
 * the buttons go into the title row of the page instead of a bar of their own
 * (docs/design-system.md, "Toolbar"). The shell holds the place: `PageHeader`
 * registers its actions area as the `slot`, `FormToolbar` draws its buttons into
 * it, and tells `PageHeader` (`toolbarActive`) to stay at the top of the window
 * while the form scrolls. Outside the shell the slot is empty and `FormToolbar`
 * keeps its own bar, so a bare render still works.
 */
export type PageActionsSlot = {
  slot: HTMLElement | null;
  setSlot: (element: HTMLElement | null) => void;
  toolbarActive: boolean;
  setToolbarActive: (active: boolean) => void;
};

export const PageActionsSlotContext = createContext<PageActionsSlot>({
  slot: null,
  setSlot: () => undefined,
  toolbarActive: false,
  setToolbarActive: () => undefined,
});
