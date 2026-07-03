import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";
import { parse, stringify } from "smol-toml";
import type { OpenerBinary } from "./host-detection.js";

export const HANDOFF_OPENER_NAME = "vscode-handoff";
const LINKED_FILENAMES = ["keymap.toml", "init.lua", "theme.toml"];

export function getRealYaziConfigDir(
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir(),
): string {
  const xdgConfigHome = env.XDG_CONFIG_HOME;
  const base =
    xdgConfigHome && xdgConfigHome.length > 0 ? xdgConfigHome : path.join(homedir, ".config");
  return path.join(base, "yazi");
}

/**
 * Builds just the Hand-off opener definition fragment (not a full yazi.toml
 * document). Used by syncSandboxConfigDir to merge the Hand-off wiring into
 * whatever real yazi.toml the user already has, additively.
 */
export function buildOpenerYaziToml(openerBinary: OpenerBinary): Record<string, unknown>[] {
  const desc = openerBinary === "cursor" ? "Open in Cursor" : "Open in VS Code";
  return [{ run: `${openerBinary} -g "%s"`, desc, block: false }];
}

function removeIfExists(target: string): void {
  try {
    fs.lstatSync(target);
    fs.rmSync(target, { force: true });
  } catch {
    // nothing at target; nothing to remove
  }
}

export function syncSandboxConfigDir(
  sandboxDir: string,
  realConfigDir: string,
  openerBinary: OpenerBinary,
): void {
  fs.mkdirSync(sandboxDir, { recursive: true });

  for (const filename of LINKED_FILENAMES) {
    const source = path.join(realConfigDir, filename);
    const linkPath = path.join(sandboxDir, filename);
    removeIfExists(linkPath);
    if (fs.existsSync(source)) {
      fs.symlinkSync(source, linkPath);
    }
  }

  const realYaziToml = path.join(realConfigDir, "yazi.toml");
  let parsed: Record<string, any> = {};
  if (fs.existsSync(realYaziToml)) {
    parsed = parse(fs.readFileSync(realYaziToml, "utf8")) as Record<string, any>;
  }

  if (typeof parsed.opener !== "object" || parsed.opener === null) {
    parsed.opener = {};
  }
  parsed.opener[HANDOFF_OPENER_NAME] = buildOpenerYaziToml(openerBinary);

  if (typeof parsed.open !== "object" || parsed.open === null) {
    parsed.open = {};
  }
  if (!Array.isArray(parsed.open.prepend_rules)) {
    parsed.open.prepend_rules = [];
  }
  parsed.open.prepend_rules.push({ url: "*", use: HANDOFF_OPENER_NAME });

  fs.writeFileSync(path.join(sandboxDir, "yazi.toml"), stringify(parsed), "utf8");
}
