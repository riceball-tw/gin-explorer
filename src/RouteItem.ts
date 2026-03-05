import * as vscode from 'vscode';

export class RouteItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly command?: vscode.Command,
        public readonly method?: string,
        public readonly fileName?: string,
        public readonly lineNumber?: number,
        public readonly children?: RouteItem[]
    ) {
        super(label, collapsibleState);
        
        let methodCol = "gray";
        switch (method) {
            case 'GET': methodCol = "charts.green"; break;
            case 'POST': methodCol = "charts.blue"; break;
            case 'PUT': methodCol = "charts.orange"; break;
            case 'PATCH': methodCol = "charts.yellow"; break;
            case 'DELETE': methodCol = "charts.red"; break;
        }

        this.tooltip = `${this.label} (${this.fileName}:${this.lineNumber})`;
        this.description = `${this.fileName}:${this.lineNumber}`;

        if (this.method) {
            this.iconPath = new vscode.ThemeIcon("symbol-method", new vscode.ThemeColor(methodCol));
        } else {
            this.iconPath = new vscode.ThemeIcon("symbol-folder");
        }
    }
}
