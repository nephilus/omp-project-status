#!/usr/bin/env node
import { randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

const USAGE = `usage:
  pilot/stage-chief-profile.mjs --target-home <dir> [--profile chief]
  pilot/stage-chief-profile.mjs --profile-dir <dir>

Creates the isolated omp Chief profile skeleton (config.yml only). Exactly one
of --target-home or --profile-dir is required; nothing is written to a real
HOME unless it is passed explicitly.

--target-home <dir>   agent dir is <dir>/.omp/profiles/<profile>/agent
--profile-dir <dir>   writes directly into the given agent dir
--profile <name>      named profile for --target-home (default: chief)

Existing config.yml is backed up as config.yml.bak-<UTC timestamp> before
replacement; an identical config is left untouched.`;

const CONFIG_YML = `# omp Chief pilot profile skeleton staged by omp-project-status/pilot/stage-chief-profile.mjs
modelRoles:
  default: litellm/deepseek-flash:high
compaction:
  enabled: true
  thresholdTokens: 225000
  keepRecentTokens: 20000
  autoContinue: false
  asyncEnabled: false
  idleEnabled: false
  midTurnEnabled: true
memory:
  backend: off
`;

class UsageError extends Error {}

function parseArgs(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { help: true, flags };
    if (!arg.startsWith("--")) throw new UsageError(`Unexpected argument: ${arg}`);
    const eq = arg.indexOf("=");
    const name = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
    if (!["target-home", "profile-dir", "profile"].includes(name)) {
      throw new UsageError(`Unknown option: --${name}`);
    }
    let value;
    if (eq >= 0) {
      value = arg.slice(eq + 1);
    } else {
      value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`Missing value for --${name}`);
      }
      i += 1;
    }
    if (!value) throw new UsageError(`Missing value for --${name}`);
    flags[name] = value;
  }
  return { help: false, flags };
}

function timestamp() {
  return new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

function uniqueBackupPath(path) {
  const stamp = timestamp();
  let candidate = `${path}.bak-${stamp}`;
  let n = 1;
  while (existsSync(candidate)) {
    candidate = `${path}.bak-${stamp}-${n}`;
    n += 1;
  }
  return candidate;
}

function atomicWrite(path, text) {
  const dir = dirname(path);
  const tmp = join(dir, `.${basename(path)}.${process.pid}.${randomBytes(6).toString("hex")}.tmp`);
  let fd;
  try {
    fd = openSync(tmp, "wx", 0o600);
    writeSync(fd, text);
    fsyncSync(fd);
    closeSync(fd);
    fd = undefined;
    chmodSync(tmp, 0o600);
    renameSync(tmp, path);
    chmodSync(path, 0o600);
  } catch (error) {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {}
    }
    try {
      unlinkSync(tmp);
    } catch {}
    throw error;
  }
}

function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`error: ${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }
  if (parsed.help) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  try {
    const { flags } = parsed;
    if (flags["target-home"] && flags["profile-dir"]) {
      throw new UsageError("Pass only one of --target-home or --profile-dir");
    }
    if (!flags["target-home"] && !flags["profile-dir"]) {
      throw new UsageError("Refusing to write without --target-home or --profile-dir");
    }
    const profile = flags.profile ?? "chief";
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(profile)) {
      throw new UsageError(`Invalid profile name: ${profile}`);
    }

    let profileDir;
    if (flags["profile-dir"]) {
      profileDir = resolve(flags["profile-dir"]);
    } else {
      const targetHome = resolve(flags["target-home"]);
      if (targetHome === "/") {
        throw new Error("Refusing to stage a profile with --target-home /");
      }
      profileDir = join(targetHome, ".omp", "profiles", profile, "agent");
    }
    if (profileDir === "/" || dirname(profileDir) === profileDir) {
      throw new Error(`Refusing unsafe profile directory: ${profileDir}`);
    }
    if (existsSync(profileDir)) {
      const stat = lstatSync(profileDir);
      if (stat.isSymbolicLink() || !stat.isDirectory()) {
        throw new Error(`Profile directory is not a real directory: ${profileDir}`);
      }
    }

    mkdirSync(profileDir, { recursive: true, mode: 0o700 });
    chmodSync(profileDir, 0o700);
    const configPath = join(profileDir, "config.yml");
    if (existsSync(configPath)) {
      const stat = lstatSync(configPath);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error(`Refusing to replace non-regular config: ${configPath}`);
      }
      const existing = readFileSync(configPath, "utf8");
      if (existing === CONFIG_YML) {
        process.stdout.write(`unchanged ${configPath}\n`);
        process.stdout.write(`profile_dir=${profileDir}\n`);
        return 0;
      }
      const backup = uniqueBackupPath(configPath);
      copyFileSync(configPath, backup);
      chmodSync(backup, 0o600);
      atomicWrite(configPath, CONFIG_YML);
      process.stdout.write(`backed up ${configPath} -> ${backup}\n`);
      process.stdout.write(`wrote ${configPath}\n`);
      process.stdout.write(`profile_dir=${profileDir}\n`);
      return 0;
    }

    atomicWrite(configPath, CONFIG_YML);
    process.stdout.write(`created ${configPath}\n`);
    process.stdout.write(`profile_dir=${profileDir}\n`);
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`error: ${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    process.stderr.write(`error: ${error.message}\n`);
    return 1;
  }
}

process.exit(main(process.argv.slice(2)));
