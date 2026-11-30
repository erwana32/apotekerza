// Copies the company logo from source/ into apps/web/public/brand/.
//
// source/ is the single source of the logo (docs/branding.md, rule 1). The app
// never redraws, recolours, crops, or re-exports it: this step copies the files
// verbatim, and the copies are generated, never edited (rule 2). Vite serves
// public/ as-is, so /brand/logo.svg resolves in dev and in a build.
//
// Runs from the predev and prebuild scripts. It fails loudly when source/ is
// missing, so a broken asset never reaches production silently.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(here, "..");
const repoRoot = resolve(webRoot, "..", "..");

const ASSETS = ["logo.svg", "logo-mark.png"];
const sourceDir = resolve(repoRoot, "source");
const targetDir = resolve(webRoot, "public", "brand");

if (!existsSync(sourceDir)) {
  console.error(`brand: source directory not found at ${sourceDir}`);
  process.exit(1);
}

mkdirSync(targetDir, { recursive: true });

for (const asset of ASSETS) {
  const from = resolve(sourceDir, asset);
  if (!existsSync(from)) {
    console.error(`brand: ${asset} is missing from source/; it is the only source of the logo`);
    process.exit(1);
  }
  copyFileSync(from, resolve(targetDir, asset));
  console.log(`brand: copied source/${asset} -> public/brand/${asset}`);
}
