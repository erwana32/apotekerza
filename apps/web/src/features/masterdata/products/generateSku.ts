import type { ProductType } from "@/shared/api/types";

/** Prefix by product type; the deferred `service` type has no code. */
const PREFIXES: Partial<Record<ProductType, string>> = {
  drug: "OB",
  medical_device: "AK",
  general_goods: "UM",
};

type Token = { kind: "letter" | "digit"; value: string };

function isAsciiLetter(character: string): boolean {
  return character >= "A" && character <= "Z";
}

function isAsciiDigit(character: string): boolean {
  return character >= "0" && character <= "9";
}

/**
 * tokeniseName uppercases, strips diacritics, and turns every non-alphanumeric
 * character into a separator. A "." or "," between two digits is removed
 * instead ("1.000" -> "1000"). A change from letters to digits (or back) also
 * separates tokens ("500mg" -> "500", "MG").
 */
function tokeniseName(name: string): Token[] {
  const normalised = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const tokens: Token[] = [];
  let current = "";
  let kind: Token["kind"] | null = null;

  const flush = () => {
    if (current) {
      tokens.push({ kind: kind as Token["kind"], value: current });
    }
    current = "";
    kind = null;
  };

  for (let index = 0; index < normalised.length; index += 1) {
    const character = normalised[index];
    if (isAsciiLetter(character) || isAsciiDigit(character)) {
      const nextKind: Token["kind"] = isAsciiDigit(character) ? "digit" : "letter";
      if (kind !== null && kind !== nextKind) {
        flush();
      }
      kind = nextKind;
      current += character;
      continue;
    }
    const betweenDigits =
      (character === "." || character === ",") &&
      isAsciiDigit(normalised[index - 1] ?? "") &&
      isAsciiDigit(normalised[index + 1] ?? "");
    if (!betweenDigits) {
      flush();
    }
  }
  flush();

  return tokens;
}

/**
 * generateSku builds `<PREFIX>-<BODY>` from the product type and name. Letter
 * tokens keep three characters and only the first four are used; digit tokens
 * are kept whole and all are used. Tokens stay in their original order. An
 * empty body (no letters or digits) means no code can be generated.
 */
export function generateSku(productType: ProductType, name: string): string {
  const prefix = PREFIXES[productType];
  if (!prefix) {
    return "";
  }

  let body = "";
  let letterTokens = 0;
  for (const token of tokeniseName(name)) {
    if (token.kind === "letter") {
      if (letterTokens >= 4) {
        continue;
      }
      letterTokens += 1;
      body += token.value.slice(0, 3);
    } else {
      body += token.value;
    }
  }

  return body ? `${prefix}-${body}` : "";
}
