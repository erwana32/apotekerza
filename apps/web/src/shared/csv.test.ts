import { describe, expect, it } from "vitest";

import { decimalCell, escapeCsvCell, toCsv, withBom } from "./csv";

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

  it("exports a number as a number, without a formula guard", () => {
    expect(escapeCsvCell(-5)).toBe("-5");
    expect(escapeCsvCell(0)).toBe("0");
    expect(escapeCsvCell(0.5)).toBe("0.5");
  });

  it("renders a non-finite number as an empty cell", () => {
    expect(escapeCsvCell(Number.NaN)).toBe("");
    expect(escapeCsvCell(Number.POSITIVE_INFINITY)).toBe("");
    expect(escapeCsvCell(Number.NEGATIVE_INFINITY)).toBe("");
  });

  it("still guards a string that only looks negative", () => {
    // A phone number or a text value must never be read as a number.
    expect(escapeCsvCell("-5")).toBe("'-5");
  });

  it("neutralises a leading tab or carriage return", () => {
    expect(escapeCsvCell("\t=1+1")).toBe("'\t=1+1");
    expect(escapeCsvCell("\rfoo")).toBe(`"'\rfoo"`);
  });
});

describe("decimalCell", () => {
  it("emits a valid decimal string verbatim, keeping every digit", () => {
    expect(escapeCsvCell(decimalCell("-1500.00"))).toBe("-1500.00");
    expect(escapeCsvCell(decimalCell("12"))).toBe("12");
    expect(escapeCsvCell(decimalCell("0.0001"))).toBe("0.0001");
    expect(escapeCsvCell(decimalCell("1234567890123456789.1234"))).toBe(
      "1234567890123456789.1234",
    );
  });

  it("falls back to the guarded text path for a non-decimal string", () => {
    expect(escapeCsvCell(decimalCell("=1+1"))).toBe("'=1+1");
    expect(escapeCsvCell(decimalCell("-"))).toBe("'-");
    // `1e5` is not a plain decimal, so it is treated as text (unchanged here).
    expect(escapeCsvCell(decimalCell("1e5"))).toBe("1e5");
    expect(escapeCsvCell(decimalCell("1.2.3"))).toBe("1.2.3");
  });
});

describe("toCsv", () => {
  it("joins the header and rows with CRLF", () => {
    expect(toCsv(["nama", "aktif"], [["Admin", true]])).toBe("nama,aktif\r\nAdmin,true");
  });

  it("escapes every cell of every row", () => {
    expect(toCsv(["a", "b"], [["x,y", 'q"z']])).toBe('a,b\r\n"x,y","q""z"');
  });

  it("writes a negative number and a decimal string as numbers", () => {
    expect(toCsv(["qty", "amount"], [[-5, decimalCell("-1500.00")]])).toBe(
      "qty,amount\r\n-5,-1500.00",
    );
  });

  it("still quotes a text cell containing a comma", () => {
    expect(toCsv(["a"], [["x,y"]])).toBe('a\r\n"x,y"');
  });
});

describe("withBom", () => {
  it("prefixes the UTF-8 byte-order mark", () => {
    const value = withBom("a,b");
    expect(value.charCodeAt(0)).toBe(0xfeff);
    expect(value.slice(1)).toBe("a,b");
  });
});
