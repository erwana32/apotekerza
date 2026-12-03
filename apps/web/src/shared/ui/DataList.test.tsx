import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DataItem, DataList } from "./DataList";

describe("DataList", () => {
  it("pairs each label with its value as a term and a definition", () => {
    render(
      <DataList>
        <DataItem label="Nama">Apotek Erza</DataItem>
        <DataItem label="Telepon">—</DataItem>
      </DataList>,
    );
    expect(screen.getByText("Nama").tagName).toBe("DT");
    expect(screen.getByText("Apotek Erza").tagName).toBe("DD");
    expect(screen.getByText("—")).toBeInTheDocument();
  });

  it("marks the value with a hairline, like the view mode of a form", () => {
    render(
      <DataList>
        <DataItem label="Nama">Apotek Erza</DataItem>
      </DataList>,
    );
    expect(screen.getByText("Apotek Erza")).toHaveClass("border-b");
  });
});
