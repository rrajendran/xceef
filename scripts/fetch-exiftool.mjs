// Downloads the official ExifTool distribution into src-tauri/resources/exiftool so it ships inside the app.
//   macOS / Linux : the Perl distribution (exiftool + lib/), run with the system `perl`.
//   Windows       : the self-contained exiftool.exe bundle from exiftool.org.
// Idempotent: does nothing when the pinned version is already present. Pass --force to re-download.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = process.env.EXIFTOOL_VERSION || "13.69";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dest = join(root, "src-tauri", "resources", "exiftool");
const stamp = join(dest, ".version");
const win = process.platform === "win32";

if (!process.argv.includes("--force") && existsSync(stamp) && readFileSync(stamp, "utf8").trim() === VERSION + (win ? "-win" : "")) {
  console.log(`ExifTool ${VERSION} already present`);
  process.exit(0);
}

// exiftool.org does not always serve archives, so use the upstream GitHub tag (Perl sources) and the SourceForge mirror (Windows exe).
const file = win ? `exiftool-${VERSION}_64.zip` : `Image-ExifTool-${VERSION}.tar.gz`;
const url = win
  ? `https://downloads.sourceforge.net/project/exiftool/${file}`
  : `https://github.com/exiftool/exiftool/archive/refs/tags/${VERSION}.tar.gz`;
console.log(`Downloading ${url}`);
const res = await fetch(url);
if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
const buf = Buffer.from(await res.arrayBuffer());
console.log(`sha256 ${createHash("sha256").update(buf).digest("hex")}  (${buf.length} bytes)`);

const tmp = join(root, "src-tauri", "target", "exiftool-download");
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
const archive = join(tmp, file);
writeFileSync(archive, buf);
// Extract with the system `tar` (bsdtar on macOS/Windows 10+, GNU tar on Linux).
execFileSync("tar", ["-xf", archive, "-C", tmp], { stdio: "inherit" });

const inner = readdirSync(tmp).find((n) => n !== file && !n.startsWith("."));
if (!inner) throw new Error("Archive was empty");
rmSync(dest, { recursive: true, force: true });
mkdirSync(dirname(dest), { recursive: true });
renameSync(join(tmp, inner), dest);
if (win) renameSync(join(dest, "exiftool(-k).exe"), join(dest, "exiftool.exe"));
if (!win) {
  // Keep only what is needed to run: the script, its library, and the licence.
  for (const n of readdirSync(dest)) if (!["exiftool", "lib", "LICENSE", "README"].includes(n)) rmSync(join(dest, n), { recursive: true, force: true });
}
writeFileSync(stamp, VERSION + (win ? "-win" : ""));
rmSync(tmp, { recursive: true, force: true });
console.log(`ExifTool ${VERSION} ready in ${dest}`);
