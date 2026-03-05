import * as vscode from 'vscode';
import { GinRouteTreeProvider } from './treeProvider';

export function activate(context: vscode.ExtensionContext) {
    const rootPath = (vscode.workspace.workspaceFolders && (vscode.workspace.workspaceFolders.length > 0))
        ? vscode.workspace.workspaceFolders[0].uri.fsPath : undefined;

    const ginRouteProvider = new GinRouteTreeProvider(rootPath);
    vscode.window.registerTreeDataProvider('ginExplorer', ginRouteProvider);

    vscode.commands.registerCommand('ginExplorer.refresh', () => {
        ginRouteProvider.refresh();
    });

    vscode.commands.registerCommand('ginExplorer.openRoute', (filePath: string, line: number) => {
        vscode.workspace.openTextDocument(filePath).then(doc => {
            vscode.window.showTextDocument(doc).then(editor => {
                const pos = new vscode.Position(line, 0);
                editor.selection = new vscode.Selection(pos, pos);
                editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
            });
        });
    });
}

export function deactivate() {}
