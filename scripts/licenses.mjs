// Writes public/third-party-licenses.txt: the license texts of every Rust
// crate and every runtime npm package the app ships, grouped so each
// distinct text appears once. Runs before each production build.
//
// Environment (all optional):
//   HEDON_LICENSES_CARGO    Cargo.toml to list crates from
//                           (default: src-tauri/Cargo.toml)
//   HEDON_LICENSES_NODE     more package.json folders whose runtime
//                           dependencies ship, comma separated
//   HEDON_LICENSES_SKIP     crate or package names to leave out, comma separated
//   HEDON_LICENSES_PREFACE  text files to put at the top, comma separated

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const here = path.resolve(import.meta.dirname, "..");
const out = path.join(here, "public", "third-party-licenses.txt");
const manifest = path.resolve(
  process.env.HEDON_LICENSES_CARGO ??
    path.join(here, "src-tauri", "Cargo.toml"),
);
const nodeRoots = [
  here,
  ...(process.env.HEDON_LICENSES_NODE ?? "")
    .split(",")
    .filter(Boolean)
    .map((p) => path.resolve(p)),
];
const skip = new Set(
  (process.env.HEDON_LICENSES_SKIP ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
);

const LICENSE_FILE =
  /^(licen[cs]e|copying|notice|copyright|unlicense)([-._].*)?$/i;

function licenseFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter(
      (f) => LICENSE_FILE.test(f) && fs.statSync(path.join(dir, f)).isFile(),
    )
    .sort()
    .map((f) =>
      fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n").trim(),
    );
}

// Texts for packages that ship none, taken from their repositories:
// scripts/license-texts/<name>.txt covers <name> and <name>_* / <name>-*
const knownDir = path.join(import.meta.dirname, "license-texts");
const known = fs.existsSync(knownDir)
  ? fs
      .readdirSync(knownDir)
      .map((f) => [
        path.basename(f, ".txt"),
        fs.readFileSync(path.join(knownDir, f), "utf8").trim(),
      ])
  : [];
const knownText = (name) =>
  known.find(
    ([k]) => name === k || name.startsWith(`${k}_`) || name.startsWith(`${k}-`),
  )?.[1];

/** @type {{kind: string, name: string, version: string, license: string, url: string, texts: string[]}[]} */
const entries = [];

// Rust crates. Fetch first so every crate's files are on disk.
function cargo(args) {
  return execFileSync("cargo", [...args, "--manifest-path", manifest], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "inherit"],
  });
}
try {
  cargo(["fetch", "--locked", "--offline"]);
} catch {
  cargo(["fetch", "--locked"]);
}
// Only crates that end up in a Windows or Linux build: follow normal
// dependencies from the workspace, leaving out build and test ones.
const PLATFORMS = ["x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu"];
let meta;
const shipped = new Set();
for (const platform of PLATFORMS) {
  meta = JSON.parse(
    cargo([
      "metadata",
      "--locked",
      "--offline",
      "--format-version",
      "1",
      "--filter-platform",
      platform,
    ]),
  );
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const stack = [...meta.workspace_members];
  while (stack.length) {
    const id = stack.pop();
    if (shipped.has(id)) continue;
    shipped.add(id);
    for (const d of nodes.get(id)?.deps ?? []) {
      if (d.dep_kinds.some((k) => k.kind === null)) stack.push(d.pkg);
    }
  }
}
const members = new Set(meta.workspace_members);
for (const p of meta.packages) {
  if (members.has(p.id) || skip.has(p.name) || !shipped.has(p.id)) continue;
  let dir = path.dirname(p.manifest_path);
  let texts = licenseFiles(dir);
  if (p.license_file) {
    const f = path.resolve(dir, p.license_file);
    if (fs.existsSync(f))
      texts = [fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n").trim()];
  }
  // A path or git crate may keep its license at the repository root
  for (
    let up = 0;
    !texts.length && !p.source?.startsWith("registry") && up < 3;
    up++
  ) {
    dir = path.dirname(dir);
    texts = licenseFiles(dir);
  }
  if (!texts.length && knownText(p.name)) texts = [knownText(p.name)];
  entries.push({
    kind: "crate",
    name: p.name,
    version: p.version,
    license: p.license ?? (p.license_file ? "see file" : "unspecified"),
    url:
      p.repository ??
      (p.source?.startsWith("git+")
        ? p.source.slice(4).replace(/[?#].*$/, "")
        : `https://crates.io/crates/${p.name}`),
    texts,
  });
}

// npm packages: runtime dependencies only, following each one's own
function findPackage(name, fromDir) {
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    const pj = path.join(dir, "node_modules", name, "package.json");
    if (fs.existsSync(pj)) return pj;
    if (path.dirname(dir) === dir) return null;
  }
}
const seenPackages = new Set();
function walk(name, fromDir) {
  const pj = findPackage(name, fromDir);
  if (!pj)
    throw new Error(`licenses: can't find npm package ${name} from ${fromDir}`);
  // Follow links: with pnpm-style installs a package's own dependencies
  // sit beside its real folder, not its link
  const dir = fs.realpathSync(path.dirname(pj));
  if (seenPackages.has(dir)) return;
  seenPackages.add(dir);
  const j = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
  if (!skip.has(j.name)) {
    const license =
      typeof j.license === "string"
        ? j.license
        : (j.licenses ?? []).map((l) => l.type ?? l).join(" OR ") ||
          "unspecified";
    const repo =
      typeof j.repository === "string" ? j.repository : j.repository?.url;
    entries.push({
      kind: "npm",
      name: j.name,
      version: j.version,
      license,
      url: repo ?? `https://www.npmjs.com/package/${j.name}`,
      texts: licenseFiles(dir).length
        ? licenseFiles(dir)
        : [knownText(j.name)].filter(Boolean),
    });
  }
  for (const dep of Object.keys(j.dependencies ?? {})) walk(dep, dir);
}
for (const root of nodeRoots) {
  const j = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  for (const dep of Object.keys(j.dependencies ?? {})) walk(dep, root);
}

// Group packages that share the same text
const key = (texts) => texts.map((t) => t.replace(/\s+/g, " ")).join("\n\f\n");
const groups = new Map();
const bare = [];
for (const e of entries.sort((a, b) =>
  `${a.kind}${a.name}${a.version}`.localeCompare(
    `${b.kind}${b.name}${b.version}`,
  ),
)) {
  if (!e.texts.length) {
    bare.push(e);
    continue;
  }
  const k = key(e.texts);
  if (!groups.has(k)) groups.set(k, { texts: e.texts, entries: [] });
  groups.get(k).entries.push(e);
}

const webUrl = (u) =>
  u
    .replace(/^git\+/, "")
    .replace(/^git:\/\//, "https://")
    .replace(/^github:/, "https://github.com/")
    .replace(/^git@github\.com:/, "https://github.com/")
    .replace(/^([\w-]+\/[\w.-]+)$/, "https://github.com/$1")
    .replace(/\.git$/, "");
const line = (e) =>
  `  ${e.name} ${e.version} (${e.kind}, ${e.license}) ${webUrl(e.url)}`;
const rule = "=".repeat(78);
let text = "";
for (const f of (process.env.HEDON_LICENSES_PREFACE ?? "")
  .split(",")
  .filter(Boolean)) {
  text += fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n").trim();
  text += `\n\n${"-".repeat(78)}\n\n`;
}
text += `Third-party software

This app includes the open-source software listed below, used under the
license texts that follow each list. Source code for every package is
available at the address given beside it.

${entries.length} packages.
`;
for (const g of [...groups.values()].sort(
  (a, b) => b.entries.length - a.entries.length,
)) {
  text += `\n${rule}\n${g.entries.map(line).join("\n")}\n${rule}\n\n${g.texts.join(`\n\n${"-".repeat(78)}\n\n`)}\n`;
}
if (bare.length) {
  text += `\n${rule}\nThese packages ship no license file; each is used under the license named\nbeside it, whose standard text is published at https://spdx.org/licenses/\n${rule}\n${bare.map(line).join("\n")}\n`;
}

fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, text);
console.log(
  `licenses: ${entries.length} packages, ${groups.size} texts, ${bare.length} without a file -> ${path.relative(process.cwd(), out)} (${Math.round(text.length / 1024)} KB)`,
);
