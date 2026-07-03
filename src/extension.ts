import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('yaziIntegration.toggle', () => {
      vscode.window.showInformationMessage('Yazi Integration: toggle command placeholder');
    })
  );
}

export function deactivate(): void {}
