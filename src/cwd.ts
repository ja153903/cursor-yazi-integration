export interface WorkspaceFolderLike {
  uri: { fsPath: string };
}

export function resolveInitialCwd(
  workspaceFolders: readonly WorkspaceFolderLike[] | undefined,
): string | undefined {
  if (!workspaceFolders || workspaceFolders.length === 0) {
    return undefined;
  }
  return workspaceFolders[0].uri.fsPath;
}
