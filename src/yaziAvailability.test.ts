import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isYaziAvailable } from './yaziAvailability.js';

test('returns false when yazi is not on PATH', () => {
  const emptyDir = mkdtempSync(join(tmpdir(), 'yazi-test-empty-'));
  const result = isYaziAvailable({ ...process.env, PATH: emptyDir });
  assert.equal(result, false);
  rmSync(emptyDir, { recursive: true, force: true });
});

test('returns true when a yazi executable is on PATH', () => {
  const binDir = mkdtempSync(join(tmpdir(), 'yazi-test-bin-'));
  const fakeYazi = join(binDir, 'yazi');
  writeFileSync(fakeYazi, '#!/bin/sh\necho "yazi 0.0.0-fake"\n');
  chmodSync(fakeYazi, 0o755);
  const result = isYaziAvailable({ ...process.env, PATH: binDir });
  assert.equal(result, true);
  rmSync(binDir, { recursive: true, force: true });
});
