import { describe, expect, it } from "vitest";

import { escapeCsvCell, toCsv, withBom } from "./csv";

describe("escapeCsvCell", () => {
  it("returns plain text unchanged", () => {
    expect(escapeCsvCell("halo")).toBe("halo");
    expect(escapeCsvCell(42)).toBe("42");
  });

  it("quotes a value containing a comma", () => {
    expect(escapeCsvCell("Jl. Merdeka, No. 1")).toBe('"Jl. Merdeka, No. 1"');
  });

  it("doubles embedded quotes", () => {
    expect(escapeCsvCell('Nama "Apotek"')).toBe('"Nama ""Apotek"""');
  });

  it("quotes a value containing a newline", () => {
    expect(escapeCsvCell("baris1\nbaris2")).toBe('"baris1\nbaris2"');
  });

  it("neutralises a spreadsheet formula", () => {
    expect(escapeCsvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(escapeCsvCell("+62")).toBe("'+62");
    expect(escapeCsvCell("-1")).toBe("'-1");
    expect(escapeCsvCell("@user")).toBe("'@user");
  });

  it("renders null and undefined as an empty cell", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
  });
});

describe("toCsv", () => {
  it("joins the header and rows with CRLF", () => {
    expect(toCsv(["nama", "aktif"], [["Admin", true]])).toBe("nama,aktif\r\nAdmin,true");
  });

  it("escapes every cell of every row", () => {
    expect(toCsv(["a", "b"], [["x,y", 'q"z']])).toBe('a,b\r\n"x,y","q""z"');
  });
});

describe("withBom", () => {
  it("prefixes the UTF-8 byte-order mark", () => {
    const value = withBom("a,b");
    expect(value.charCodeAt(0)).toBe(0xfeff);
    expect(value.slice(1)).toBe("a,b");
  });
});
