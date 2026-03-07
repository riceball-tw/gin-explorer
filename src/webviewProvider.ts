import * as vscode from 'vscode';
import * as path from 'path';

interface RouteInfo {
    label: string;
    method: string;
    filePath: string;
    line: number;
    fileName: string;
}

export class GinRouteWebviewProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'ginExplorer';
    private _view?: vscode.WebviewView;
    private _extensionUri: vscode.Uri;
    private _rootPath: string | undefined;
    private _routes: RouteInfo[] = [];

    constructor(extensionUri: vscode.Uri, rootPath: string | undefined) {
        this._extensionUri = extensionUri;
        this._rootPath = rootPath;
    }

    public async resolveWebviewView(
        webviewView: vscode.WebviewView,
        context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken,
    ) {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        await this._loadRoutes();
        webviewView.webview.html = this._getHtmlForWebview();

        webviewView.webview.onDidReceiveMessage(async (data) => {
            if (data.type === 'refresh') {
                await this._loadRoutes();
                this._updateRouteList();
            } else if (data.type === 'openRoute') {
                const route = this._routes.find(r => 
                    `${r.method} ${r.fileName}:${r.line}` === data.id
                );
                if (route) {
                    this._openRoute(route);
                }
            }
        });
    }

    private async _loadRoutes() {
        if (!this._rootPath) {
            this._routes = [];
            return;
        }

        const goFiles = await vscode.workspace.findFiles('**/*.go', '**/{node_modules/**,*_test.go}');
        const nonTestGoFiles = goFiles.filter(file => !file.fsPath.endsWith('_test.go'));
        const routes: RouteInfo[] = [];
        const routeRegex = /(?:\b[\w]+\.)?(GET|POST|PUT|PATCH|DELETE|OPTIONS|HEAD|Any)\s*\(\s*"([^"]+)"/g;

        for (const file of nonTestGoFiles) {
            const document = await vscode.workspace.openTextDocument(file);
            const text = document.getText();
            let match;

            while ((match = routeRegex.exec(text)) !== null) {
                const method = match[1].toUpperCase();
                const routePath = match[2];
                const position = document.positionAt(match.index);
                const line = position.line;
                const fileName = path.basename(file.fsPath);

                routes.push({
                    label: `${routePath}`,
                    method,
                    filePath: file.fsPath,
                    line,
                    fileName
                });
            }
        }

        routes.sort((a, b) => a.label.localeCompare(b.label));
        this._routes = routes;
    }

    private _openRoute(route: RouteInfo) {
        vscode.workspace.openTextDocument(route.filePath).then(doc => {
            vscode.window.showTextDocument(doc).then(editor => {
                const pos = new vscode.Position(route.line, 0);
                editor.selection = new vscode.Selection(pos, pos);
                editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
            });
        });
    }

    private _updateRouteList() {
        if (this._view) {
            this._view.webview.html = this._getHtmlForWebview();
        }
    }

    public refresh() {
        this._loadRoutes().then(() => this._updateRouteList());
    }

    private _getMethodColor(method: string): string {
        switch (method) {
            case 'GET': return '#4ec9b0';
            case 'POST': return '#569cd6';
            case 'PUT': return '#ce9178';
            case 'PATCH': return '#dcdcaa';
            case 'DELETE': return '#f14c4c';
            default: return '#808080';
        }
    }

    private _getHtmlForWebview(): string {
        const routesJson = JSON.stringify(this._routes.map(r => ({
            ...r,
            id: `${r.method} ${r.fileName}:${r.line}`
        })));

        return `<!DOCTYPE html>
<html>
<head>
    <style>
        * { box-sizing: border-box; }
        body { 
            margin: 0; 
            padding: 0; 
            font-family: var(--vscode-font-family);
            font-size: var(--vscode-font-size);
            color: var(--vscode-foreground);
            background: var(--vscode-editor-background);
        }
        .search-container {
            padding: 8px;
            border-bottom: 1px solid var(--vscode-editorWidget-border);
        }
        .search-input {
            width: 100%;
            padding: 6px 10px;
            background: var(--vscode-input-background);
            color: var(--vscode-input-foreground);
            border: 1px solid var(--vscode-input-border);
            border-radius: 4px;
            outline: none;
            font-size: 13px;
        }
        .search-input:focus {
            border-color: var(--vscode-focusBorder);
        }
        .route-list {
            padding: 4px 0;
            overflow-y: auto;
            max-height: calc(100vh - 60px);
        }
        .route-item {
            display: flex;
            align-items: center;
            padding: 6px 12px;
            cursor: pointer;
            border-bottom: 1px solid transparent;
        }
        .route-item:hover {
            background: var(--vscode-list-hoverBackground);
        }
        .route-item:active {
            background: var(--vscode-list-activeSelectionBackground);
        }
        .method {
            font-weight: 600;
            font-size: 11px;
            padding: 2px 6px;
            border-radius: 3px;
            margin-right: 8px;
            min-width: 55px;
            text-align: center;
        }
        .path {
            flex: 1;
            overflow: hidden;
            text-overflow: white-space: nowrap ellipsis;
           ;
        }
        .file-info {
            font-size: 11px;
            color: var(--vscode-descriptionForeground);
            margin-left: 8px;
            white-space: nowrap;
        }
        .empty-state {
            padding: 20px;
            text-align: center;
            color: var(--vscode-descriptionForeground);
        }
        @media (max-width: 280px) {
            .file-info {
                display: none;
            }
        }
    </style>
</head>
<body>
    <div class="search-container">
        <input type="text" class="search-input" id="search-input" placeholder="Search routes..." />
    </div>
    <div class="route-list" id="route-list"></div>
    <script>
        const vscode = acquireVsCodeApi();
        let routes = ${routesJson};

        function renderRoutes(filter = '') {
            const list = document.getElementById('route-list');
            const filterLower = filter.toLowerCase();
            
            const filtered = routes.filter(r => 
                r.label.toLowerCase().includes(filterLower) ||
                r.fileName.toLowerCase().includes(filterLower)
            );

            if (filtered.length === 0) {
                list.innerHTML = '<div class="empty-state">No routes found</div>';
                return;
            }

            list.innerHTML = filtered.map(route => {
                const methodColors = {
                    'GET': '#4ec9b0',
                    'POST': '#569cd6', 
                    'PUT': '#ce9178',
                    'PATCH': '#dcdcaa',
                    'DELETE': '#f14c4c',
                    'OPTIONS': '#808080',
                    'HEAD': '#808080'
                };
                const color = methodColors[route.method] || '#808080';
                return \`<div class="route-item" data-id="\${route.id}">
                    <span class="method" style="color: \${color}; border: 1px solid \${color}">\${route.method}</span>
                    <span class="path">\${route.label}</span>
                    <span class="file-info">\${route.fileName}:\${route.line + 1}</span>
                </div>\`;
            }).join('');
        }

        document.getElementById('search-input').addEventListener('input', (e) => {
            renderRoutes(e.target.value);
        });

        document.getElementById('route-list').addEventListener('click', (e) => {
            const item = e.target.closest('.route-item');
            if (item) {
                vscode.postMessage({ type: 'openRoute', id: item.dataset.id });
            }
        });

        renderRoutes();
    </script>
</body>
</html>`;
    }
}
