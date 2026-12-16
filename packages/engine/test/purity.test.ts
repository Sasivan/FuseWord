import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SOURCE_DIR = fileURLToPath(new URL('../src', import.meta.url));

function engineSources(): Array<{ name: string; text: string }> {
  return readdirSync(SOURCE_DIR)
    .filter((name) => name.endsWith('.ts'))
    .map((name) => ({
      name,
      text: readFileSync(join(SOURCE_DIR, name), 'utf8'),
    }));
}

test('D-06 engine never reads the wall clock or ambient randomness', () => {
  const forbidden = [
    { label: 'Date.now', pattern: /\bDate\.now\b/ },
    { label: 'new Date', pattern: /\bnew Date\b/ },
    { label: 'Math.random', pattern: /\bMath\.random\b/ },
    { label: 'setTimeout', pattern: /\bsetTimeout\b/ },
    { label: 'setInterval', pattern: /\bsetInterval\b/ },
    { label: 'performance.now', pattern: /\bperformance\.now\b/ },
    { label: 'process.hrtime', pattern: /\bprocess\.hrtime\b/ },
  ];

  const sources = engineSources();
  assert.ok(sources.length > 0, 'no engine sources found');

  for (const source of sources) {
    for (const rule of forbidden) {
      assert.equal(
        rule.pattern.test(source.text),
        false,
        `${source.name} must not use ${rule.label}`,
      );
    }
  }
});
