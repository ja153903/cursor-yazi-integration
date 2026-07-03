import * as vscode from "vscode";
import * as path from "node:path";
import { detectOpenerBinary } from "./host-detection.js";
import { isYaziAvailable } from "./yazi-availability.js";
import { getRealYaziConfigDir, syncSandboxConfigDir } from "./sandbox-config.js";
import { YaziSessionManager } from "./session.js";

export function activate(context: vscode.ExtensionContext): void {
  const useSandbox = process.platform !== "win32";
  const sandboxDir = path.join(context.globalStorageUri.fsPath, "yazi-sandbox");

  if (useSandbox) {
    try {
      const openerBinary = detectOpenerBinary(vscode.env.appName);
      syncSandboxConfigDir(sandboxDir, getRealYaziConfigDir(), openerBinary);
    } catch (err) {
      console.error("Yazi Integration: failed to sync sandbox config directory", err);
    }
  }

  const sessionManager = new YaziSessionManager(sandboxDir, useSandbox);
  context.subscriptions.push(sessionManager);

  context.subscriptions.push(
    vscode.commands.registerCommand("yaziIntegration.toggle", () => {
      if (!isYaziAvailable()) {
        vscode.window.showErrorMessage(
          "yazi was not found on PATH. Install it from https://yazi-rs.github.io/docs/installation/ to use this extension.",
        );
        return;
      }
      sessionManager.toggle(vscode.workspace.workspaceFolders);
    }),
  );
}

export function deactivate(): void {}
