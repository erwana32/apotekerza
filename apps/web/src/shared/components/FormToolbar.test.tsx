import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FormToolbar } from "./FormToolbar";
import { PageActionsSlotContext } from "./pageActionsSlot";

const renderBar = (props: Partial<Parameters<typeof FormToolbar>[0]> = {}) =>
  render(
    <MemoryRouter>
      <form>
        <FormToolbar {...props} />
      </form>
    </MemoryRouter>,
  );

describe("FormToolbar", () => {
  it("has Batal and Simpan, and Simpan submits the form", () => {
    renderBar({ cancelTo: "/daftar" });
    expect(screen.getByRole("link", { name: "Batal" })).toHaveAttribute("href", "/daftar");
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveAttribute("type", "submit");
  });

  it("says Belum disimpan only while there are changes and nothing is being saved", () => {
    const first = renderBar({ dirty: false });
    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
    first.unmount();

    const second = renderBar({ dirty: true });
    expect(screen.getByRole("status")).toHaveTextContent("Belum disimpan");
    second.unmount();

    renderBar({ dirty: true, pending: true });
    expect(screen.queryByText("Belum disimpan")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Menyimpan/ })).toBeDisabled();
  });

  it("shows no buttons for a read-only record and no Batal without a target", () => {
    const first = renderBar({ editable: false });
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
    first.unmount();

    renderBar();
    expect(screen.queryByRole("link", { name: "Batal" })).not.toBeInTheDocument();
  });

  it("uses the given label for the save button", () => {
    renderBar({ submitLabel: "Simpan perubahan" });
    expect(screen.getByRole("button", { name: "Simpan perubahan" })).toBeInTheDocument();
  });
});

const noSlot = {
  slot: null,
  setSlot: () => undefined,
  tabsSlot: null,
  setTabsSlot: () => undefined,
  toolbarActive: false,
  setToolbarActive: () => undefined,
  tabsActive: false,
  setTabsActive: () => undefined,
  phoneBar: false,
  setPhoneBar: () => undefined,
};

describe("FormToolbar in the title row", () => {
  function Page({ children, onSubmit }: { children?: ReactNode; onSubmit: () => void }) {
    const [slot, setSlot] = useState<HTMLElement | null>(null);
    const [tabsSlot, setTabsSlot] = useState<HTMLElement | null>(null);
    const [toolbarActive, setToolbarActive] = useState(false);
    const [tabsActive, setTabsActive] = useState(false);
    return (
      <PageActionsSlotContext.Provider value={{
          ...noSlot,
          slot,
          setSlot,
          tabsSlot,
          setTabsSlot,
          toolbarActive,
          setToolbarActive,
          tabsActive,
          setTabsActive,
        }}>
        <MemoryRouter>
          <header data-testid="header" data-sticky={toolbarActive}>
            <div ref={setSlot} />
            <div ref={setTabsSlot} data-testid="tabs-row" data-tabs={tabsActive} />
          </header>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <FormToolbar cancelTo="/daftar" dirty>
              {children}
            </FormToolbar>
          </form>
        </MemoryRouter>
      </PageActionsSlotContext.Provider>
    );
  }

  it("draws a form without tabs into the title row, makes the row stick, and still submits the form", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<Page onSubmit={onSubmit} />);

    const header = screen.getByTestId("header");
    expect(within(header).getByRole("button", { name: "Simpan" })).toBeInTheDocument();
    expect(within(header).getByRole("link", { name: "Batal" })).toBeInTheDocument();
    expect(within(header).getByRole("status")).toHaveTextContent("Belum disimpan");
    expect(header).toHaveAttribute("data-sticky", "true");

    await user.click(within(header).getByRole("button", { name: "Simpan" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("puts the tabs in a row of the header, with the buttons in the title row, so the whole header stays on top", async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(
      <Page onSubmit={onSubmit}>
        <div role="tablist" aria-label="Bagian" />
      </Page>,
    );

    const header = screen.getByTestId("header");
    expect(within(screen.getByTestId("tabs-row")).getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByTestId("tabs-row")).toHaveAttribute("data-tabs", "true");
    expect(header).toHaveAttribute("data-sticky", "true");
    await user.click(within(header).getByRole("button", { name: "Simpan" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("keeps the tabs in the header for a read-only record, with no buttons", () => {
    render(
      <PageActionsSlotContext.Provider value={{ ...noSlot, tabsSlot: document.body, slot: document.body }}>
        <MemoryRouter>
          <form>
            <FormToolbar editable={false}>
              <div role="tablist" aria-label="Bagian" />
            </FormToolbar>
          </form>
        </MemoryRouter>
      </PageActionsSlotContext.Provider>,
    );
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Simpan" })).not.toBeInTheDocument();
  });

  it("keeps its own bar when there is no header to hold the tabs (a bare render)", () => {
    renderBar({ children: <div role="tablist" /> });
    expect(screen.getByRole("button", { name: "Simpan" })).toHaveAttribute("type", "submit");
  });
});

describe("FormToolbar on a phone", () => {
  afterEach(() => vi.unstubAllGlobals());

  function onPhone() {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
  }

  it("draws the buttons as a bar at the bottom of the screen, and no top bar when there are no tabs", () => {
    onPhone();
    const setPhoneBar = vi.fn();
    render(
      <PageActionsSlotContext.Provider
        value={{ ...noSlot, slot: document.body, setPhoneBar }}
      >
        <MemoryRouter>
          <form>
            <FormToolbar cancelTo="/daftar" dirty />
          </form>
        </MemoryRouter>
      </PageActionsSlotContext.Provider>,
    );
    const save = screen.getByRole("button", { name: "Simpan" });
    expect(save).toHaveAttribute("type", "submit");
    expect(save.parentElement).toHaveClass("max-md:fixed", "max-md:bottom-0");
    expect(setPhoneBar).toHaveBeenCalledWith(true);
  });

  it("keeps the tabs on top and moves the buttons to the bottom bar", () => {
    onPhone();
    renderBar({ cancelTo: "/daftar", children: <div role="tablist" /> });
    expect(screen.getByRole("tablist")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Simpan" }).parentElement).toHaveClass("max-md:fixed");
  });
});
