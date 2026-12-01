// The confidentiality scan. Private terms (real companies, private sources, retired working names) never go in
// the repo, so they are read at run time from three places, any of which may be absent.
//   .denylist            one term per line, beside package.json, ignored by git
//   DENYLIST_FILE        a path to the same format, such as a file kept in another private folder
//   DENYLIST             the same lines in an environment variable, which is how CI gets them from a secret
// A hit names the file, the line and the term's position in its list, never the term or the matched text,
// so a failing run in a public CI log gives nothing away.
// Usage: node scripts/confidential.mjs [--staged] [paths...]   (exits 1 on any hit)
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

// Public terms can be named in output, since they are already in this file. Besides the two banned topics, they
// are CareBird's real-world neighbors, names close to CareBird's or real care companies a visitor could mistake
// for it, so the fiction never borrows one. Everyday words such as "honor" and "papa" stay off on purpose.
/** @type {string[]} */
export const PUBLIC_TERMS = [
  "peptide",
  "sandwich generation",
  // Name echoes
  "CareBridge",
  "Carelon",
  "CareMore",
  "CaringBridge",
  "Birdie",
  "Bluebird Care",
  "Bluebird Homecare",
  // Care coordination companies
  "Wellthy",
  "Cariloop",
  "Included Health",
  "Thyme Care",
  "Hera",
  "Home Instead",
  "Care.com",
];

/** @param {string} text */
const lines = (text) =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

/**
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 * @returns {string[]}
 */
export function privateTerms(env = process.env, cwd = process.cwd()) {
  /** @type {string[]} */
  const out = [];
  const local = path.join(cwd, ".denylist");
  if (fs.existsSync(local)) out.push(...lines(fs.readFileSync(local, "utf8")));
  if (env.DENYLIST_FILE && fs.existsSync(env.DENYLIST_FILE)) out.push(...lines(fs.readFileSync(env.DENYLIST_FILE, "utf8")));
  if (env.DENYLIST) out.push(...lines(env.DENYLIST));
  return [...new Set(out)];
}

// Case, accents and curly apostrophes are folded, so "Barron’s", "BARRON'S" and "barrons" style variants of a
// listed term still match, and a space in a term also matches a hyphen. A term matches only as whole words, so a short name never fires inside a longer word.
const fold = (s) => s.normalize("NFKD").replace(/\p{M}/gu, "").replace(/[‘’]/g, "'").toLowerCase();
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const matcher = (term) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(fold(term).replace(/[\s-]+/g, " ")).replace(/ /g, "[\\s-]+")}(?![\\p{L}\\p{N}])`, "u");

// files is a list of [path, text]. Returns one hit per file, line and term.
/** @typedef {{ file: string, line: number, label: string }} Hit */
/**
 * @param {[string, string][]} files
 * @param {{ publicTerms?: string[], privateTerms?: string[] }} [opts]
 * @returns {Hit[]}
 */
export function scan(files, { publicTerms = PUBLIC_TERMS, privateTerms: priv = [] } = {}) {
  const terms = [...publicTerms.map((t, i) => ({ re: matcher(t), label: `"${t}"` })), ...priv.map((t, i) => ({ re: matcher(t), label: `private term ${i + 1}` }))];
  /** @type {Hit[]} */
  const hits = [];
  for (const [file, text] of files) {
    fold(text)
      .split("\n")
      .forEach((line, n) => {
        for (const t of terms) if (t.re.test(line)) hits.push({ file, line: n + 1, label: t.label });
      });
  }
  return hits;
}

/** @param {Hit} h */
export const describe = (h) => `${h.file}:${h.line} matches ${h.label}`;

const TEXT = /\.(json|ya?ml|md|mdx|ts|tsx|mjs|js|css|html|txt|csv)$/i;
// This file holds the public list, so it is the one file never scanned.
const SELF = "scripts/confidential.mjs";
const scannable = (p) => TEXT.test(p) && path.relative(process.cwd(), p) !== SELF;

function walk(p, out) {
  if (!fs.existsSync(p)) return;
  if (fs.statSync(p).isDirectory()) for (const e of fs.readdirSync(p)) walk(path.join(p, e), out);
  else if (scannable(p)) out.push([p, fs.readFileSync(p, "utf8")]);
}

function stagedFiles() {
  const names = execFileSync("git", ["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
  return names.filter(scannable).map((n) => [n, execFileSync("git", ["show", `:${n}`], { encoding: "utf8" })]);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const files = [];
  if (args.includes("--staged")) files.push(...stagedFiles());
  for (const a of args.filter((a) => !a.startsWith("--"))) walk(a, files);
  const priv = privateTerms();
  const hits = scan(files, { privateTerms: priv });
  if (hits.length) {
    console.error(`Confidentiality scan failed, ${hits.length} hit(s):\n- ` + hits.map(describe).join("\n- "));
    process.exit(1);
  }
  console.log(`Confidentiality scan passed. ${files.length} files, ${PUBLIC_TERMS.length} public and ${priv.length} private terms.`);
}
