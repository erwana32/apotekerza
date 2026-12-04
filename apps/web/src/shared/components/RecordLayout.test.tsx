import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { RecordLayout } from "./RecordLayout";

// jsdom does not evaluate media queries, so the breakpoint itself (CSS, Tailwind `xl`, 1280 px) is checked
// through the classes that carry it, and the order and the landmarks through the DOM.
describe("RecordLayout", () => {
  it("puts the form first and the history after it in the document, so a narrow window and a screen reader read the form first", () => {
    render(
      <RecordLayout aside={<p>Riwayat produk</p>}>
        <p>Formulir produk</p>
      </RecordLayout>,
    );

    const form = screen.getByText("Formulir produk");
    const history = screen.getByText("Riwayat produk");
    expect(form.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("names the side panel as a landmark, 'Riwayat' unless told otherwise", () => {
    const { unmount } = render(
      <RecordLayout aside={<p>isi</p>}>
        <p>form</p>
      </RecordLayout>,
    );
    expect(screen.getByRole("complementary", { name: "Riwayat" })).toHaveTextContent("isi");
    unmount();

    render(
      <RecordLayout aside={<p>isi</p>} asideLabel="Catatan">
        <p>form</p>
      </RecordLayout>,
    );
    expect(screen.getByRole("complementary", { name: "Catatan" })).toBeInTheDocument();
  });

  it("has two columns from xl, about two thirds and one third, with a side panel of at least 20rem", () => {
    const { container } = render(
      <RecordLayout aside={<p>isi</p>}>
        <p>form</p>
      </RecordLayout>,
    );

    expect(container.firstElementChild).toHaveClass(
      "xl:grid",
      "xl:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)]",
      "xl:items-start",
    );
    // Below xl there is no grid class, so the two stack, with a gap between them.
    expect(container.firstElementChild).toHaveClass("space-y-6", "xl:space-y-0");
  });

  it("keeps the side panel in view while the form scrolls, and lets it scroll inside itself when it is tall", () => {
    render(
      <RecordLayout aside={<p>isi</p>}>
        <p>form</p>
      </RecordLayout>,
    );

    const panel = screen.getByRole("complementary");
    expect(panel).toHaveClass("xl:sticky", "xl:top-16", "xl:overflow-y-auto", "xl:max-h-[calc(100dvh-10rem)]");
    // Under the sticky page header (z-10), never over it.
    expect(panel).toHaveClass("xl:z-0");
  });

  it("lets the form shrink instead of stretching the grid (min-w-0)", () => {
    render(
      <RecordLayout aside={<p>isi</p>}>
        <p data-testid="inside">form</p>
      </RecordLayout>,
    );
    expect(screen.getByTestId("inside").parentElement).toHaveClass("min-w-0");
  });

  it("uses the whole width, with no second column and no landmark, when there is no side panel", () => {
    const { container } = render(
      <RecordLayout>
        <p>form</p>
      </RecordLayout>,
    );

    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(container.firstElementChild?.className ?? "").not.toContain("xl:grid");
    expect(screen.getByText("form")).toBeInTheDocument();
  });

  it("treats null and false like no side panel, so a screen can pass its permission check straight in", () => {
    const { rerender } = render(
      <RecordLayout aside={null}>
        <p>form</p>
      </RecordLayout>,
    );
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();

    rerender(
      <RecordLayout aside={false}>
        <p>form</p>
      </RecordLayout>,
    );
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("merges a class given by the screen", () => {
    const { container } = render(
      <RecordLayout aside={<p>isi</p>} className="mt-2">
        <p>form</p>
      </RecordLayout>,
    );
    expect(container.firstElementChild).toHaveClass("mt-2", "xl:grid");
  });
});
