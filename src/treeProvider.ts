import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { RouteItem } from './RouteItem';

export class GinRouteTreeProvider implements vscode.TreeDataProvider<RouteItem> {

    private _onDidChangeTreeData: vscode.EventEmitter<RouteItem | undefined | void> = new vscode.EventEmitter<RouteItem | undefined | void>();
    readonly onDidChangeTreeData: vscode.Event<RouteItem | undefined | void> = this._onDidChangeTreeData.event;

    constructor(private workspaceRoot: string | undefined) {}

    refresh(): void {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(element: RouteItem): vscode.TreeItem {
        return element;
    }

    getChildren(element?: RouteItem): Thenable<RouteItem[]> {
        if (!this.workspaceRoot) {
            vscode.window.showInformationMessage('No Go workspace found');
            return Promise.resolve([]);
        }

        if (element) {
            // No nested children right now, just a flat list of routes
            return Promise.resolve(element.children || []);
        } else {
            return this.getRoutesInWorkspace();
        }
    }

    private async getRoutesInWorkspace(): Promise<RouteItem[]> {
        const goFiles = await vscode.workspace.findFiles('**/*.go', '**/node_modules/**');
        const routes: RouteItem[] = [];

        // Simple Regex for Gin route definitions: `r.GET("/path", handler)`
        // Matches `r`, `.`, `GET|POST|...`, `(`, `"path"`, ...
        const routeRegex = /(?:\b[\w]+\.)?(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|Any)\s*\(\s*"([^"]+)"/g;
        // Group regex for nested routes
        // This is tricky without AST parsing, so we will focus on direct method calls first.

        for (const file of goFiles) {
            const document = await vscode.workspace.openTextDocument(file);
            const text = document.getText();
            let match;

            // Optional: reset lastIndex if reusing regex, but we are re-declaring inside or it's g meaning we iterate
            while ((match = routeRegex.exec(text)) !== null) {
                const method = match[1].toUpperCase();
                const routePath = match[2];
                // Find line number
                const position = document.positionAt(match.index);
                const line = position.line;

                const fileName = path.basename(file.fsPath);

                const item = new RouteItem(
                    `${method} ${routePath}`,
                    vscode.TreeItemCollapsibleState.None,
                    {
                        command: 'ginExplorer.openRoute',
                        title: 'Open Route',
                        arguments: [file.fsPath, line]
                    },
                    method,
                    fileName,
                    line + 1
                );
                routes.push(item);
            }
        }

        // Sort by path
        routes.sort((a, b) => a.label.localeCompare(b.label));
        return routes;
    }
}
