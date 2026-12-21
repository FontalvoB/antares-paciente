import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const bundle = 'ai.agenticwellness.app';
const production = {
  schema: 1,
  mode: 'production',
  gateway: 'https://erp.agenticwellness.ai',
  web: 'https://www.agenticwellness.ai',
  paidWelcome: 'https://agenticwellness.ai',
};
const script = fileURLToPath(new URL('./check-ios-upload-destination.mjs', import.meta.url));

function check(t, manifest, id = bundle, lane) {
  const tmp = mkdtempSync(join(tmpdir(), 'ios-upload-target-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const path = join(tmp, 'ios-release-target.json');
  if (manifest !== undefined) writeFileSync(path, JSON.stringify(manifest));
  const result = spawnSync(process.execPath, [script, path, id, ...(lane ? [lane] : [])], { encoding: 'utf8' });
  assert.ifError(result.error);
  return result;
}

test('the production payload targets the standalone Apple record', t => {
  for (const lane of [undefined, 'auto', 'agentic']) {
    const result = check(t, production, bundle, lane);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /lane=agentic/);
  }
});

test('the existing CoppAdresd record, legacy lane, and mixed payloads are rejected', t => {
  assert.equal(check(t, production, 'com.coppadresd.mobile').status, 1);
  assert.equal(check(t, production, bundle, 'legacy').status, 1);
  for (const manifest of [
    undefined,
    { ...production, schema: 2 },
    { ...production, mode: 'development' },
    { ...production, gateway: 'https://erp.coppadresd.com' },
    { ...production, gateway: 'https://erp.agenticwellness.ai.example.test' },
    { ...production, web: 'https://www.coppadresd.com' },
    { ...production, paidWelcome: '' },
    { ...production, paidWelcome: 'https://www.agenticwellness.ai' },
  ]) {
    const result = check(t, manifest);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /upload blocked/i);
  }
});

test('the dev lane accepts only the erp-dev gateway, and production never does', t => {
  const dev = { ...production, gateway: 'https://erp-dev.agenticwellness.ai' };
  const ok = check(t, dev, bundle, 'agentic-dev');
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /lane=agentic-dev/);
  assert.equal(check(t, dev, bundle, 'agentic').status, 1);
  assert.equal(check(t, dev).status, 1);
  assert.equal(check(t, production, bundle, 'agentic-dev').status, 1);
  assert.equal(check(t, { ...dev, gateway: 'https://erp-dev.agenticwellness.ai.example.test' }, bundle, 'agentic-dev').status, 1);
  assert.equal(check(t, { ...dev, mode: 'development' }, bundle, 'agentic-dev').status, 1);
});
