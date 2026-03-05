import * as assert from 'assert';
import * as vscode from 'vscode';

import { GinRouteTreeProvider } from '../treeProvider';

function replaceProperty<T extends object, K extends keyof T>(
	target: T,
	key: K,
	value: T[K]
): () => void {
	const descriptor = Object.getOwnPropertyDescriptor(target, key);
	Object.defineProperty(target, key, {
		configurable: true,
		writable: true,
		value,
	});

	return () => {
		if (descriptor) {
			Object.defineProperty(target, key, descriptor);
		} else {
			delete (target as Record<PropertyKey, unknown>)[key as PropertyKey];
		}
	};
}

suite('Extension Test Suite', () => {
	const restoreFns: Array<() => void> = [];

	teardown(() => {
		while (restoreFns.length > 0) {
			restoreFns.pop()?.();
		}
	});

	test('GinRouteTreeProvider returns empty list when workspace root is undefined', async () => {
		const provider = new GinRouteTreeProvider(undefined);
		const children = await provider.getChildren();
		assert.deepStrictEqual(children, []);
	});

	test('GinRouteTreeProvider parses and sorts Gin routes from Go files', async () => {
		const goText = [
			'package main',
			'func setup(r *gin.Engine) {',
			'\tr.POST("/z", createZ)',
			'\tapi := r.Group("/v1")',
			'\tapi.GET("/a", getA)',
			'\tapi.Any("/m", anyM)',
			'}',
		].join('\n');

		const fakeUri = vscode.Uri.file('/tmp/mock-routes.go');
		const fakeDocument = {
			getText: () => goText,
			positionAt: (offset: number) => {
				const linesBefore = goText.slice(0, offset).split('\n').length - 1;
				return new vscode.Position(linesBefore, 0);
			},
		} as unknown as vscode.TextDocument;

		restoreFns.push(replaceProperty(vscode.workspace, 'findFiles', async () => [fakeUri]));
		restoreFns.push(replaceProperty(vscode.workspace, 'openTextDocument', async () => fakeDocument));

		const provider = new GinRouteTreeProvider('/tmp/workspace');
		const children = await provider.getChildren();

		assert.strictEqual(children.length, 3);
		assert.deepStrictEqual(children.map(item => item.label), [
			'ANY /m',
			'GET /a',
			'POST /z',
		]);
		assert.deepStrictEqual(children.map(item => item.lineNumber), [6, 5, 3]);
		assert.deepStrictEqual(children.map(item => item.command?.arguments?.[1]), [5, 4, 2]);
		assert.ok(children.every(item => item.command?.command === 'ginExplorer.openRoute'));
	});

	test('extension commands are available and openRoute jumps to requested line', async () => {
		let shownDocument: vscode.TextDocument | undefined;
		const fakeDocument = {
			uri: vscode.Uri.file('/tmp/open-route.go'),
		} as unknown as vscode.TextDocument;

		const fakeEditor = {
			selection: undefined as unknown as vscode.Selection,
			revealRange: () => undefined,
		} as unknown as vscode.TextEditor;

		restoreFns.push(replaceProperty(vscode.workspace, 'openTextDocument', async () => {
			shownDocument = fakeDocument;
			return fakeDocument;
		}));
		restoreFns.push(replaceProperty(vscode.window, 'showTextDocument', async () => fakeEditor));

		const commands = await vscode.commands.getCommands(true);
		assert.ok(commands.includes('ginExplorer.refresh'));
		assert.ok(commands.includes('ginExplorer.openRoute'));

		await vscode.commands.executeCommand('ginExplorer.refresh');
		await vscode.commands.executeCommand('ginExplorer.openRoute', '/tmp/open-route.go', 2);

		await new Promise(resolve => setTimeout(resolve, 0));

		assert.strictEqual(shownDocument?.uri.fsPath, '/tmp/open-route.go');
		assert.strictEqual(fakeEditor.selection.active.line, 2);
	});
});
