import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { test } from 'node:test';

const run = promisify(execFile);
const cli = new URL('../static/freebin.mjs', import.meta.url).pathname;

test('replay reads only an explicitly selected regular body file and bounds its size', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'freebin-cli-file-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const requests = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    requests.push(JSON.parse(Buffer.concat(chunks).toString()));
    response.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const env = {
    ...process.env,
    FREEBIN_URL: `http://127.0.0.1:${server.address().port}`,
    FREEBIN_API_KEY: 'synthetic-test-key',
  };
  const replay = ['replay', 'bin', 'request', 'https://example.test'];
  const file = join(directory, 'body.json');
  await writeFile(file, '{"safe":true}');
  await run(process.execPath, [cli, ...replay, '--body-file', file], { env });
  assert.equal(requests[0].body, '{"safe":true}');
  await run(process.execPath, [cli, ...replay, '--body', 'literal'], { env });
  assert.equal(requests[1].body, 'literal');
  const link = join(directory, 'link.json');
  await symlink(file, link);
  const large = join(directory, 'large.json');
  await writeFile(large, 'x'.repeat(1024 * 1024 + 1));
  for (const path of [directory, link, large]) {
    await assert.rejects(run(process.execPath, [cli, ...replay, '--body-file', path], { env }));
  }
  assert.equal(requests.length, 2, 'rejected files must not be sent');
});
