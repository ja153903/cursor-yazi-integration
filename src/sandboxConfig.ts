import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import type { OpenerBinary } from './hostDetection.js';

export const HANDOFF_OPENER_NAME = 'vscode-handoff';
const LINKED_FILENAMES = ['keymap.toml', 'init.lua', 'theme.toml'];

export function getRealYaziConfigDir(
  env: NodeJS.ProcessEnv = process.env,
  homedir: string = os.homedir()
): string {
  const xdgConfigHome = env.XDG_CONFIG_HOME;
  const base = xdgConfigHome && xdgConfigHome.length > 0 ? xdgConfigHome : path.join(homedir, '.config');
  return path.join(base, 'yazi');
}

export function buildOpenerYaziToml(openerBinary: OpenerBinary): string {
  const desc = openerBinary === 'cursor' ? 'Open in Cursor' : 'Open in VS Code';
  return [
    '[opener]',
    `${HANDOFF_OPENER_NAME} = [{ run = '${openerBinary} -g "$@"', desc = "${desc}", block = false }]`,
    '',
    '[open]',
    `prepend_open = [{ url = "*", use = "${HANDOFF_OPENER_NAME}" }]`,
    '',
  ].join('\n');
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
  openerBinary: OpenerBinary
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

  fs.writeFileSync(path.join(sandboxDir, 'yazi.toml'), buildOpenerYaziToml(openerBinary), 'utf8');
}
