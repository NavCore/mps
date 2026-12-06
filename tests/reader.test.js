import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import data from '../assets/js/evandelja-data.js';
import { makeModel, filterModel, initialState, normalize } from '../assets/js/evandelja-core.js';
import { renderPage, root, routes } from '../tools/render.mjs';

const model = makeModel(data);
const state = { view: 'merged', query: '', book: '', stage: '', chapter: '' };

test('all original items occur exactly once in the 515 merged entries', () => {
  assert.deepEqual(data.books.map(b => [b.code, b.chapters, b.items.length]), [['MT',28,261],['MK',16,155],['LK',24,263],['IV',21,192]]);
  assert.equal(model.originals.length, 871);
  assert.equal(model.groups.length, 515);
  assert.equal(model.stages.length, 25);
  assert.equal(model.originalToMerged.size, 871);
  assert.equal(new Set(model.groups.map(g => g.id)).size, 515);
  for (const [index, group] of model.groups.entries()) assert.equal(group.number, index + 1);
  assert.equal(data.audit.chapter_audit.length, 89);
  assert.equal(data.audit.chapter_audit.reduce((n,c) => n+c.source_verse_numbers,0), 3771);
  assert.ok(data.audit.chapter_audit.every(c => c.uncovered_source_verses.length === 0));
});

test('invalid missing and duplicate mappings fail instead of losing content silently', () => {
  const broken = structuredClone(data); broken.stages[0].groups[0].source_ids = [];
  assert.throws(() => makeModel(broken), /Incomplete/);
  const duplicate = structuredClone(data); duplicate.stages[0].groups[0].source_ids.push('MT-001');
  assert.throws(() => makeModel(duplicate), /Invalid/);
});

test('gospel selection filters individual outlines and never limits the merged outline', () => {
  for (const book of data.books) {
    const result = filterModel(model, { ...state, book: book.code });
    assert.equal(result.individual.length, book.items.length);
    assert.equal(result.merged.length, 515);
  }
});

test('search accepts Croatian accents, common noun inflections, and reference notation', () => {
  assert.equal(normalize('ČĆŽŠĐ'), 'cczsd');
  const accent = filterModel(model, { ...state, query: 'učenici' });
  assert.ok(accent.merged.length > 0);
  assert.deepEqual(accent.merged.map(g => g.id), filterModel(model, { ...state, query: 'ucenici' }).merged.map(g => g.id));
  assert.ok(filterModel(model, { ...state, query: 'gubavac' }).merged.length > 0);
  assert.ok(filterModel(model, { ...state, query: 'Mt6:9' }).individual.length > 0);
  const interiorVerse = filterModel(model, { ...state, query: 'Mt 5,9' });
  assert.ok(interiorVerse.individual.length > 0);
  assert.ok(interiorVerse.individual.every(i => i.book === 'MT' && i.chapter === 5 && i.start <= 9 && i.end >= 9));
  assert.ok(interiorVerse.merged.every(g => g.references.some(r => r.book === 'MT' && r.chapter === 5 && r.start <= 9 && r.end >= 9)));
  assert.equal(filterModel(model, { ...state, query: 'nepostojecarijec123' }).merged.length, 0);
});

test('editorial sections and source chapters have independent effects across tabs', () => {
  const filters = { ...state, book: 'IV', chapter: '2', stage: '1' };
  const result = filterModel(model, filters);
  assert.ok(result.merged.every(g => g.stage === '1'));
  assert.ok(result.merged.some(g => !g.bookCodes.has('IV')));
  assert.ok(result.individual.length > 0);
  assert.ok(result.individual.every(i => i.book === 'IV' && i.chapter === 2));
  assert.equal(filterModel(model, { ...state, chapter: '2' }).individual.length, 871);
  const parsed = initialState(model, new URLSearchParams('prikaz=zasebno&evandelje=MK&poglavlje=99&odjeljak=999'));
  assert.equal(parsed.chapter, ''); assert.equal(parsed.stage, ''); assert.equal(parsed.view, 'individual');
  const merged = initialState(model, new URLSearchParams('evandelje=MT&poglavlje=2'));
  assert.equal(merged.book, ''); assert.equal(merged.chapter, '');
  const individual = initialState(model, new URLSearchParams('prikaz=zasebno'));
  assert.equal(individual.book, ''); assert.equal(individual.chapter, '');
});

test('source URLs, range boundaries and labels remain valid', () => {
  for (const item of model.originals) {
    assert.ok(item.start <= item.end && item.chapter > 0);
    const url = new URL(item.source_url);
    assert.equal(url.hostname, 'biblija.ks.hr');
    assert.equal(Number(url.searchParams.get('chapter')), item.chapter);
    assert.equal(url.hash, '#verse-' + item.start);
  }
  for (const group of model.groups) assert.ok(group.references.length > 0 && group.source_ids.length > 0);
});

test('rendered routes contain no unresolved Liquid or broken local asset links', async () => {
  for (const filename of routes.values()) {
    const html = await renderPage(filename);
    assert.ok(!/{{|{%/.test(html));
    assert.ok(html.includes('lang="hr"'));
    for (const match of html.matchAll(/(?:src|href|data-image)="(\/[^"?#]*)/g)) {
      const url = match[1];
      if (routes.has(url)) continue;
      assert.ok(url.startsWith('/assets/'), `Unexpected local link ${url} in ${filename}`);
      await access(path.join(root, url));
    }
    assert.equal((html.match(/id="sadrzaj"/g) || []).length, 1);
    assert.ok(html.includes('Pravila privatnosti MPS aplikacije'));
  }
  const config = await readFile(path.join(root, '_config.yml'), 'utf8');
  assert.ok(config.includes('https://mojprozorsvjetla.com'));
  assert.equal((await readFile(path.join(root, 'CNAME'), 'utf8')).trim(), 'mojprozorsvjetla.com');
});
