import * as vscode from 'vscode';
import { GinRouteWebviewProvider } from './webviewProvider';

export function activate(context: vscode.ExtensionContext) {
    const rootPath = (vscode.workspace.workspaceFolders && (vscode.workspace.workspaceFolders.length > 0))
        ? vscode.workspace.workspaceFolders[0].uri.fsPath : undefined;

    const ginRouteProvider = new GinRouteWebviewProvider(context.extensionUri, rootPath);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(GinRouteWebviewProvider.viewType, ginRouteProvider)
    );

    context.subscriptions.push(
        vscode.commands.registerCommand('ginExplorer.refresh', () => {
            ginRouteProvider.refresh();
        })
    );
}

export function deactivate() {}
