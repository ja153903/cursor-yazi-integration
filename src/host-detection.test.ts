import assert from "node:assert/strict";
import { test } from "node:test";
import { detectOpenerBinary } from "./host-detection.js";

test("detects cursor from an appName containing Cursor", () => {
  assert.equal(detectOpenerBinary("Cursor"), "cursor");
});

test("detects code for standard VS Code appName", () => {
  assert.equal(detectOpenerBinary("Visual Studio Code"), "code");
});

test("falls back to code for unrecognized forks (e.g. VSCodium)", () => {
  assert.equal(detectOpenerBinary("VSCodium"), "code");
});
