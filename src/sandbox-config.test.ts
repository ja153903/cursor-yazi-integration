import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, readFileSync, lstatSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "smol-toml";
import {
  getRealYaziConfigDir,
  buildOpenerYaziToml,
  syncSandboxConfigDir,
  HANDOFF_OPENER_NAME,
} from "./sandbox-config.js";

test("getRealYaziConfigDir prefers XDG_CONFIG_HOME when set", () => {
  const result = getRealYaziConfigDir({ XDG_CONFIG_HOME: "/xdg" }, "/home/user");
  assert.equal(result, "/xdg/yazi");
});

test("getRealYaziConfigDir falls back to ~/.config/yazi", () => {
  const result = getRealYaziConfigDir({}, "/home/user");
  assert.equal(result, "/home/user/.config/yazi");
});

test("buildOpenerYaziToml embeds the detected binary using yazi placeholder syntax", () => {
  const opener = buildOpenerYaziToml("cursor");
  assert.equal(opener[0].run, 'cursor -g "%s"');
  assert.equal(opener[0].block, false);
});

test("syncSandboxConfigDir symlinks existing real config files and skips missing ones", () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), "yazi-real-"));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), "yazi-sandbox-")), "sandbox");
  writeFileSync(join(realConfigDir, "keymap.toml"), "# fake keymap\n");
  // init.lua and theme.toml intentionally absent from realConfigDir

  syncSandboxConfigDir(sandboxDir, realConfigDir, "code");

  const keymapLink = lstatSync(join(sandboxDir, "keymap.toml"));
  assert.ok(keymapLink.isSymbolicLink());
  assert.equal(readFileSync(join(sandboxDir, "keymap.toml"), "utf8"), "# fake keymap\n");
  assert.throws(() => lstatSync(join(sandboxDir, "init.lua")));

  const yaziToml = readFileSync(join(sandboxDir, "yazi.toml"), "utf8");
  assert.match(yaziToml, /code -g \\"%s\\"/);
  assert.match(yaziToml, /prepend_rules/);
  assert.doesNotMatch(yaziToml, /prepend_open/);
  assert.doesNotMatch(yaziToml, /\$@/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});

test("syncSandboxConfigDir is idempotent and picks up a changed opener binary", () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), "yazi-real-"));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), "yazi-sandbox-")), "sandbox");
  writeFileSync(join(realConfigDir, "keymap.toml"), "# v1\n");

  syncSandboxConfigDir(sandboxDir, realConfigDir, "code");
  syncSandboxConfigDir(sandboxDir, realConfigDir, "cursor");

  const yaziToml = readFileSync(join(sandboxDir, "yazi.toml"), "utf8");
  assert.match(yaziToml, /cursor -g \\"%s\\"/);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});

test("syncSandboxConfigDir falls back to an opener-only yazi.toml when the real dir has none", () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), "yazi-real-"));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), "yazi-sandbox-")), "sandbox");
  // no yazi.toml written into realConfigDir at all

  syncSandboxConfigDir(sandboxDir, realConfigDir, "code");

  const yaziToml = readFileSync(join(sandboxDir, "yazi.toml"), "utf8");
  const parsed = parse(yaziToml) as any;
  assert.ok(parsed.opener[HANDOFF_OPENER_NAME]);
  assert.equal(parsed.opener[HANDOFF_OPENER_NAME][0].run, 'code -g "%s"');
  assert.deepEqual(parsed.open.prepend_rules, [{ url: "*", use: HANDOFF_OPENER_NAME }]);

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});

test("syncSandboxConfigDir merges the Hand-off opener into an existing real yazi.toml, preserving user settings", () => {
  const realConfigDir = mkdtempSync(join(tmpdir(), "yazi-real-"));
  const sandboxDir = join(mkdtempSync(join(tmpdir(), "yazi-sandbox-")), "sandbox");

  const realToml = [
    "[opener]",
    "edit = [",
    '    { run = \'hx "%s"\', block = true, desc = "Helix", for = "unix" }',
    "]",
    "",
    "[open]",
    "prepend_rules = [",
    '    { mime = "text/*", use = "edit" }',
    "]",
    "",
  ].join("\n");
  writeFileSync(join(realConfigDir, "yazi.toml"), realToml);

  syncSandboxConfigDir(sandboxDir, realConfigDir, "cursor");

  const yaziToml = readFileSync(join(sandboxDir, "yazi.toml"), "utf8");
  const parsed = parse(yaziToml) as any;

  // Pre-existing opener entries survive.
  assert.ok(parsed.opener.edit);
  assert.equal(parsed.opener.edit[0].run, 'hx "%s"');
  assert.equal(parsed.opener.edit[0].desc, "Helix");

  // Hand-off opener added additively, using yazi's %s placeholder syntax.
  assert.ok(parsed.opener[HANDOFF_OPENER_NAME]);
  assert.equal(parsed.opener[HANDOFF_OPENER_NAME][0].run, 'cursor -g "%s"');
  assert.equal(parsed.opener[HANDOFF_OPENER_NAME][0].block, false);

  // Pre-existing prepend_rules entries survive, and the Hand-off rule is appended.
  assert.equal(parsed.open.prepend_rules.length, 2);
  assert.deepEqual(parsed.open.prepend_rules[0], { mime: "text/*", use: "edit" });
  assert.deepEqual(parsed.open.prepend_rules[1], { url: "*", use: HANDOFF_OPENER_NAME });

  rmSync(realConfigDir, { recursive: true, force: true });
  rmSync(sandboxDir, { recursive: true, force: true });
});
