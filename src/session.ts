import * as vscode from "vscode";
import { buildTerminalOptions } from "./terminal-options.js";

export class YaziSessionManager {
  private terminal: vscode.Terminal | undefined;
  private visible = false;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly sandboxDir: string,
    private readonly useSandbox: boolean,
  ) {
    this.disposables.push(
      vscode.window.onDidCloseTerminal((closed) => {
        if (closed === this.terminal) {
          this.terminal = undefined;
          this.visible = false;
        }
      }),
    );
  }

  toggle(workspaceFolders: readonly vscode.WorkspaceFolder[] | undefined): void {
    if (!this.terminal) {
      const options = buildTerminalOptions(this.sandboxDir, this.useSandbox, workspaceFolders);
      this.terminal = vscode.window.createTerminal({
        name: options.name,
        cwd: options.cwd,
        env: options.env,
      });
      this.terminal.sendText("yazi; exit", true);
      this.terminal.show();
      this.visible = true;
      return;
    }

    if (this.visible) {
      vscode.commands.executeCommand("workbench.action.togglePanel");
      this.visible = false;
    } else {
      this.terminal.show();
      this.visible = true;
    }
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}
