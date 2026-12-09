import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeModel } from '../assets/js/evandelja-core.js';
const manifestUrl = new URL('../assets/data/manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
test('manifest advertises only existing valid datasets with matching content versions', async () => {
  assert.equal(manifest.schemaVersion, 1);
  assert.ok(manifest.datasets.evandelja);
  for (const entry of Object.values(manifest.datasets)) {
    assert.equal(typeof entry.version, 'string');
    assert.equal(entry.schemaVersion, 2);
    assert.match(entry.url, /^[a-z-]+\.json$/);
    const data = JSON.parse(await readFile(new URL(entry.url, manifestUrl), 'utf8'));
    assert.equal(data.version, entry.version);
    if (entry === manifest.datasets.evandelja) assert.equal(makeModel(data).groups.length, 277);
  }
});

