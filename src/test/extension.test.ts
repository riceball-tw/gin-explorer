import * as assert from 'assert';
import * as vscode from 'vscode';

import { GinRouteWebviewProvider } from '../webviewProvider';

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

	test('GinRouteWebviewProvider loads routes and renders route ids in html', async () => {
		const goText = [
			'package main',
			'func setup(r *gin.Engine) {',
			'\tr.OPTIONS("/health", health)',
			'\tr.Any("/wildcard", wild)',
			'}',
		].join('\n');

		const fakeUri = vscode.Uri.file('/tmp/webview-routes.go');
		const fakeDocument = {
			getText: () => goText,
			positionAt: (offset: number) => {
				const linesBefore = goText.slice(0, offset).split('\n').length - 1;
				return new vscode.Position(linesBefore, 0);
			},
		} as unknown as vscode.TextDocument;

		restoreFns.push(replaceProperty(vscode.workspace, 'findFiles', async () => [fakeUri]));
		restoreFns.push(replaceProperty(vscode.workspace, 'openTextDocument', async () => fakeDocument));

		const provider = new GinRouteWebviewProvider(vscode.Uri.file('/tmp/ext'), '/tmp/workspace') as unknown as {
			_loadRoutes: () => Promise<void>;
			_getHtmlForWebview: () => string;
			_getMethodColor: (method: string) => string;
			_routes: Array<{ label: string }>;
		};

		await provider._loadRoutes();
		assert.deepStrictEqual(provider._routes.map(r => r.label), ['/health', '/wildcard']);

		const html = provider._getHtmlForWebview();
		assert.ok(html.includes('OPTIONS webview-routes.go:2'));
		assert.ok(html.includes('ANY webview-routes.go:3'));
		assert.ok(html.includes('route.line + 1'));
		assert.strictEqual(provider._getMethodColor('DELETE'), '#f14c4c');
		assert.strictEqual(provider._getMethodColor('WHATEVER'), '#808080');
	});

	test('GinRouteWebviewProvider excludes _test.go files from route discovery', async () => {
		const mainGoText = [
			'package main',
			'func setup(r *gin.Engine) {',
			'\tr.GET("/users", getUsers)',
			'}',
		].join('\n');

		const testGoText = [
			'package main',
			'func setup(r *gin.Engine) {',
			'\tr.GET("/test-users", getTestUsers)',
			'}',
		].join('\n');

		const mainUri = vscode.Uri.file('/tmp/main-routes.go');
		const testUri = vscode.Uri.file('/tmp/main-routes_test.go');

		const fakeDocumentMain = {
			getText: () => mainGoText,
			positionAt: (offset: number) => {
				const linesBefore = mainGoText.slice(0, offset).split('\n').length - 1;
				return new vscode.Position(linesBefore, 0);
			},
		} as unknown as vscode.TextDocument;

		const fakeDocumentTest = {
			getText: () => testGoText,
			positionAt: (offset: number) => {
				const linesBefore = testGoText.slice(0, offset).split('\n').length - 1;
				return new vscode.Position(linesBefore, 0);
			},
		} as unknown as vscode.TextDocument;

		const openTextDocumentMock = async (uri: vscode.Uri | string) => {
			const path = typeof uri === 'string' ? uri : uri.fsPath;
			if (path.endsWith('_test.go')) {
				return fakeDocumentTest;
			}
			return fakeDocumentMain;
		};

		restoreFns.push(replaceProperty(vscode.workspace, 'findFiles', async () => [mainUri, testUri]));
		restoreFns.push(replaceProperty(vscode.workspace, 'openTextDocument', openTextDocumentMock as any));

		const provider = new GinRouteWebviewProvider(vscode.Uri.file('/tmp/ext'), '/tmp/workspace') as unknown as {
			_loadRoutes: () => Promise<void>;
			_routes: Array<{ label: string; fileName: string }>;
		};

		await provider._loadRoutes();

		assert.strictEqual(provider._routes.length, 1);
		assert.strictEqual(provider._routes[0].label, '/users');
		assert.strictEqual(provider._routes[0].fileName, 'main-routes.go');
	});
});
