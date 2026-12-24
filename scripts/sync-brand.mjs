import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const brandDir = join(root, "brand");
const checkOnly = process.argv.includes("--check");

function walkFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(p));
    else if (entry.name !== "manifest.json") out.push(p);
  }
  return out.sort();
}

function sha256(path) {
  return "sha256:" + createHash("sha256").update(readFileSync(path)).digest("hex");
}

const manifestPath = join(brandDir, "manifest.json");
const files = walkFiles(brandDir);
const entries = Object.fromEntries(files.map((f) => [relative(brandDir, f), sha256(f)]));

if (checkOnly) {
  if (!existsSync(manifestPath)) {
    console.error("Missing brand/manifest.json");
    process.exit(1);
  }
  const current = JSON.parse(readFileSync(manifestPath, "utf8"));
  for (const [k, v] of Object.entries(entries)) {
    if (current.assets?.[k] !== v) {
      console.error(`Brand checksum mismatch for ${k}`);
      process.exit(1);
    }
  }
} else {
  writeFileSync(
    manifestPath,
    JSON.stringify({ version: "0.1.0", assets: entries }, null, 2) + "\n",
    "utf8",
  );
}

const syncPairs = [
  ["icons/favicon.svg", "web/public/favicon.svg"],
  ["icons/favicon.ico", "web/public/favicon.ico"],
  ["icons/apple-touch-icon.png", "web/public/apple-touch-icon.png"],
  ["icons/app-icons/icon-192.png", "web/public/icon-192.png"],
  ["icons/app-icons/icon-512.png", "web/public/icon-512.png"],
  ["social/og-image.png", "web/public/og-preview.png"],
  ["tokens/design-tokens.css", "web/src/styles/cvsthra-tokens.css"],
];

const gwRoot = resolve(root, "..", "orp-gateway");
const gwPairs = [
  ["icons/favicon.svg", "web/public/favicon.svg"],
  ["icons/favicon.ico", "web/public/favicon.ico"],
  ["tokens/design-tokens.css", "web/src/styles/cvsthra-tokens.css"],
];

for (const [base, pairs] of [
  [root, syncPairs],
  ...(existsSync(gwRoot) ? [[gwRoot, gwPairs]] : []),
]) {
  for (const [srcRel, dstRel] of pairs) {
    const src = join(brandDir, srcRel);
    const dst = join(base, dstRel);
    if (!existsSync(src)) continue;
    if (checkOnly) {
      if (!existsSync(dst) || sha256(src) !== sha256(dst)) {
        console.error(`Out-of-sync brand asset: ${dst}`);
        process.exit(1);
      }
    } else {
      mkdirSync(dirname(dst), { recursive: true });
      copyFileSync(src, dst);
    }
  }
}
console.log(checkOnly ? "Brand manifest & synced assets verified." : "Brand manifest & assets synced.");
