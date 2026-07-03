import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isYaziAvailable } from "./yazi-availability.js";

test("returns false when yazi is not on PATH", () => {
  const emptyDir = mkdtempSync(join(tmpdir(), "yazi-test-empty-"));
  const shellDir = mkdtempSync(join(tmpdir(), "yazi-test-shell-"));
  const fakeShell = join(shellDir, "fake-shell.sh");
  // Force a deterministic "no login shell fallback available either" shell,
  // so this test doesn't depend on whether the machine running it happens
  // to have yazi installed and reachable from a real login shell.
  writeFileSync(fakeShell, ["#!/bin/sh", "exit 1", ""].join("\n"));
  chmodSync(fakeShell, 0o755);

  const result = isYaziAvailable({ ...process.env, PATH: emptyDir, SHELL: fakeShell });
  assert.equal(result, false);

  rmSync(emptyDir, { recursive: true, force: true });
  rmSync(shellDir, { recursive: true, force: true });
});

test("returns true when a yazi executable is on PATH", () => {
  const binDir = mkdtempSync(join(tmpdir(), "yazi-test-bin-"));
  const fakeYazi = join(binDir, "yazi");
  writeFileSync(fakeYazi, '#!/bin/sh\necho "yazi 0.0.0-fake"\n');
  chmodSync(fakeYazi, 0o755);
  const result = isYaziAvailable({ ...process.env, PATH: binDir });
  assert.equal(result, true);
  rmSync(binDir, { recursive: true, force: true });
});

test("falls back to the login shell PATH when yazi is not directly on PATH, and finds it there", () => {
  const emptyDir = mkdtempSync(join(tmpdir(), "yazi-test-empty-"));
  const shellDir = mkdtempSync(join(tmpdir(), "yazi-test-shell-"));
  const fakeShell = join(shellDir, "fake-shell.sh");
  // Simulates a login shell that sources rc files and has yazi on its PATH,
  // even though the extension host's own PATH (passed via env) does not.
  writeFileSync(
    fakeShell,
    [
      "#!/bin/sh",
      'if [ "$1" = "-lic" ] && [ "$2" = "command -v yazi" ]; then',
      '  echo "/opt/homebrew/bin/yazi"',
      "fi",
      "",
    ].join("\n"),
  );
  chmodSync(fakeShell, 0o755);

  const result = isYaziAvailable({ ...process.env, PATH: emptyDir, SHELL: fakeShell });
  assert.equal(result, true);

  rmSync(emptyDir, { recursive: true, force: true });
  rmSync(shellDir, { recursive: true, force: true });
});

test("returns false when neither direct PATH nor the login shell can find yazi", () => {
  const emptyDir = mkdtempSync(join(tmpdir(), "yazi-test-empty-"));
  const shellDir = mkdtempSync(join(tmpdir(), "yazi-test-shell-"));
  const fakeShell = join(shellDir, "fake-shell.sh");
  // Simulates a login shell that also cannot find yazi (prints nothing).
  writeFileSync(fakeShell, ["#!/bin/sh", "exit 1", ""].join("\n"));
  chmodSync(fakeShell, 0o755);

  const result = isYaziAvailable({ ...process.env, PATH: emptyDir, SHELL: fakeShell });
  assert.equal(result, false);

  rmSync(emptyDir, { recursive: true, force: true });
  rmSync(shellDir, { recursive: true, force: true });
});
