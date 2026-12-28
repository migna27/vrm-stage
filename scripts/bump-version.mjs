import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const JSON_VERSION_FILES = [
  "package.json",
  "packages/project-schema/package.json",
  "packages/engine-core/package.json",
  "apps/player/package.json",
  "apps/editor/package.json",
  "apps/editor/src-tauri/tauri.conf.json"
];
const CARGO_TOML_PATH = "apps/editor/src-tauri/Cargo.toml";

function readCurrentVersion() {
  const confPath = path.join(rootDir, "apps/editor/src-tauri/tauri.conf.json");
  const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));
  if (typeof conf.version !== "string" || !/^\d+\.\d+\.\d+$/.test(conf.version)) {
    throw new Error(`Invalid current version in tauri.conf.json: ${String(conf.version)}`);
  }
  return conf.version;
}

function getLastTag() {
  try {
    return execFileSync("git", ["describe", "--tags", "--abbrev=0", "--match", "v*"], {
      cwd: rootDir,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
  } catch {
    return "";
  }
}

function detectNext() {
  const current = readCurrentVersion();
  const lastTag = getLastTag();
  const rangeArgs = lastTag
    ? ["log", `${lastTag}..HEAD`, "--pretty=format:%s"]
    : ["log", "--pretty=format:%s"];
  const rawLog = execFileSync("git", rangeArgs, {
    cwd: rootDir,
    encoding: "utf8"
  });
  const commits = rawLog
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^chore\(release\):/i.test(line));

  if (commits.length === 0) {
    console.log("should_release=false");
    console.log(`version=${current}`);
    console.log(`tag=v${current}`);
    return;
  }

  const [major, minor, patch] = current.split(".").map((n) => Number.parseInt(n, 10));
  const hasFeat = commits.some((msg) => /^feat(\([^)]+\))?!?:/i.test(msg));
  const nextVersion = hasFeat ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;

  console.log("should_release=true");
  console.log(`version=${nextVersion}`);
  console.log(`tag=v${nextVersion}`);
}

function applyVersion(nextVersion) {
  if (!/^\d+\.\d+\.\d+$/.test(nextVersion)) {
    throw new Error(`Invalid SemVer version '${nextVersion}'. Expected X.Y.Z.`);
  }

  for (const relPath of JSON_VERSION_FILES) {
    const absPath = path.join(rootDir, relPath);
    const raw = fs.readFileSync(absPath, "utf8");
    const parsed = JSON.parse(raw);
    parsed.version = nextVersion;
    fs.writeFileSync(absPath, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
  }

  const cargoPath = path.join(rootDir, CARGO_TOML_PATH);
  const cargoRaw = fs.readFileSync(cargoPath, "utf8");
  let replaced = false;
  const cargoNext = cargoRaw.replace(/^version\s*=\s*"[^"]*"/m, () => {
    replaced = true;
    return `version = "${nextVersion}"`;
  });
  if (!replaced) {
    throw new Error(`Could not find package version field in ${CARGO_TOML_PATH}`);
  }
  fs.writeFileSync(cargoPath, cargoNext, "utf8");
  console.log(`Updated version to ${nextVersion} in ${JSON_VERSION_FILES.length + 1} files.`);
}

const args = process.argv.slice(2);
if (args[0] === "--detect-next") {
  detectNext();
} else if (args[0] === "--apply" && args[1]) {
  applyVersion(args[1]);
} else {
  console.error("Usage: node scripts/bump-version.mjs --detect-next | --apply <X.Y.Z>");
  process.exit(1);
}
