import { resolveInitialCwd, type WorkspaceFolderLike } from "./cwd.js";

export interface TerminalOptionsLike {
  name: string;
  cwd?: string;
  env: Record<string, string>;
}

export function buildTerminalOptions(
  sandboxDir: string,
  useSandbox: boolean,
  workspaceFolders: readonly WorkspaceFolderLike[] | undefined,
): TerminalOptionsLike {
  const cwd = resolveInitialCwd(workspaceFolders);
  const env: Record<string, string> = {};
  if (useSandbox) {
    env.YAZI_CONFIG_HOME = sandboxDir;
  }
  return { name: "Yazi", cwd, env };
}
