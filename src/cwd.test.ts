import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveInitialCwd } from "./cwd.js";

test("returns the first folder fsPath when folders exist", () => {
  const result = resolveInitialCwd([
    { uri: { fsPath: "/repo-a" } },
    { uri: { fsPath: "/repo-b" } },
  ]);
  assert.equal(result, "/repo-a");
});

test("returns undefined when workspaceFolders is undefined", () => {
  assert.equal(resolveInitialCwd(undefined), undefined);
});

test("returns undefined when workspaceFolders is empty", () => {
  assert.equal(resolveInitialCwd([]), undefined);
});
