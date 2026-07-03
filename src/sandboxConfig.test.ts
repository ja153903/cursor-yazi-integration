import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, readFileSync, lstatSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getRealYaziConfigDir,
  buildOpenerYaziToml,
  syncSandboxConfigDir,
  HANDOFF_OPENER_NAME,
} from './sandboxConfig.js';

test('getRealYaziConfigDir prefers XDG_CONFIG_HOME when set', () => {
  const result = getRealYaziConfigDir({ XDG_CONFIG_HOME: '/xdg' }, '/home/user');
  assert.equal(result, '/xdg/yazi');
});

test('getRealYaziConfigDir falls back to ~/.config/yazi', () => {
  const result = getRealYaziConfigDir({}, '/home/user');
  assert.equal(result, '/home/user/.config/yazi');
});

test('buildOpenerYaziToml embeds the detected binary and opener name', () => {
  const toml = buildOpenerYaziToml('cursor');
  assert.match(toml, /cursor -g "\$@"/);
  assert.match(toml, new RegExp(HANDOFF_OPENER_NAME));
  assert.match(toml, /url = "\*"/);
});

test('syncSandboxConfigDir symlinks existing real config files and skips missing ones', () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), 'yazi-real-'));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), 'yazi-sandbox-')), 'sandbox');
  writeFileSync(join(realConfigDir, 'keymap.toml'), '# fake keymap\n');
  // init.lua and theme.toml intentionally absent from realConfigDir

  syncSandboxConfigDir(sandboxDir, realConfigDir, 'code');

  const keymapLink = lstatSync(join(sandboxDir, 'keymap.toml'));
  assert.ok(keymapLink.isSymbolicLink());
  assert.equal(readFileSync(join(sandboxDir, 'keymap.toml'), 'utf8'), '# fake keymap\n');
  assert.throws(() => lstatSync(join(sandboxDir, 'init.lua')));

  const yaziToml = readFileSync(join(sandboxDir, 'yazi.toml'), 'utf8');
  assert.match(yaziToml, /code -g "\$@"/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});

test('syncSandboxConfigDir is idempotent and picks up a changed opener binary', () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), 'yazi-real-'));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), 'yazi-sandbox-')), 'sandbox');
  writeFileSync(join(realConfigDir, 'keymap.toml'), '# v1\n');

  syncSandboxConfigDir(sandboxDir, realConfigDir, 'code');
  syncSandboxConfigDir(sandboxDir, realConfigDir, 'cursor');

  const yaziToml = readFileSync(join(sandboxDir, 'yazi.toml'), 'utf8');
  assert.match(yaziToml, /cursor -g "\$@"/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});
