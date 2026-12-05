import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderInspectorHtml } from '../inspectorWebview';

test('inspector safely bootstraps captured data and only loads local bundled assets', () => {
  const interactions = [{ id: 'request1', method: 'POST', path: '/events</script>', body: '<img src=x onerror=alert(1)>' }];
  const binUrl = 'https://freebin.org/bin/example1';
  const error = '</script><script>ignored()</script>';
  const html = renderInspectorHtml({
    interactions,
    binUrl,
    error,
    cspSource: 'vscode-webview:',
    scriptUri: 'vscode-webview://assets/inspector.js?test=1&tag="local"',
    stylesheetUri: 'vscode-webview://assets/inspector.css',
    nonce: 'test-nonce',
  });
  assert.match(html, /default-src 'none'; style-src vscode-webview:; font-src vscode-webview:; script-src 'nonce-test-nonce'/);
  assert.match(html, /<link rel="stylesheet" href="vscode-webview:\/\/assets\/inspector\.css">/);
  assert.match(html, /<script nonce="test-nonce" src="vscode-webview:\/\/assets\/inspector\.js\?test=1&amp;tag=&quot;local&quot;"><\/script>/);
  assert.doesNotMatch(html, /\/events<\/script>|<img src=x|<script>ignored/);
  const data = html.match(/<script id="inspector-data" type="application\/json">(.*?)<\/script>/s);
  assert.ok(data);
  assert.deepEqual(JSON.parse(data[1]), { interactions, binUrl, error });
  assert.equal((html.match(/<script/g) || []).length, 2);
  for (const file of ['inspector.js', 'inspector.css']) {
    assert.ok(existsSync(resolve(__dirname, '..', 'webview', file)), `${file} must be in the extension output`);
  }
});
