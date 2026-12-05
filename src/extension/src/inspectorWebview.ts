import { randomBytes } from 'node:crypto';
import type { FreebinInteraction } from './freebinClient';

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function safeJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function renderInspectorHtml({
  interactions, binUrl, error, cspSource, scriptUri, stylesheetUri,
  nonce = randomBytes(16).toString('base64url'),
}: {
  interactions: FreebinInteraction[];
  binUrl: string;
  error?: string;
  cspSource: string;
  scriptUri: string;
  stylesheetUri: string;
  nonce?: string;
}): string {
  const policy = `default-src 'none'; style-src ${cspSource}; font-src ${cspSource}; script-src 'nonce-${nonce}'`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="${escapeAttribute(policy)}">
  <title>Freebin Inspector</title>
  <link rel="stylesheet" href="${escapeAttribute(stylesheetUri)}">
</head>
<body>
  <div id="inspector"></div>
  <script id="inspector-data" type="application/json">${safeJson({ interactions, binUrl, error })}</script>
  <script nonce="${escapeAttribute(nonce)}" src="${escapeAttribute(scriptUri)}"></script>
</body>
</html>`;
}
