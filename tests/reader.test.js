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

test('every individual title comes from its merged entry without changing references or order', () => {
  const snapshot = structuredClone(data);
  const resolved = makeModel(data);
  const sourceItems = data.books.flatMap(book => book.items);
  assert.deepEqual(resolved.originals.map(item => item.id), sourceItems.map(item => item.id));
  for (const item of resolved.originals) {
    const group = resolved.groupMap.get(resolved.originalToMerged.get(item.id));
    const { title, searchIndex, book, bookName, ...referenceFields } = item;
    assert.equal(title, group.title);
    assert.deepEqual(referenceFields, sourceItems.find(source => source.id === item.id));
  }
  assert.deepEqual(data, snapshot);
});

test('renaming one merged entry updates every linked gospel title and search result', () => {
  const renamed = structuredClone(data);
  const entry = renamed.stages.flatMap(stage => stage.groups).find(group => group.number === 37);
  const ids = entry.source_ids;
  assert.ok(ids.length > 3);
  entry.title = 'UskladjeniNaslovZaProvjeru';
  for (const book of renamed.books) for (const item of book.items) {
    if (ids.includes(item.id)) item.title = 'ZastarjeliNaslovZaProvjeru';
  }
  const next = makeModel(renamed);
  const result = filterModel(next, { ...state, query: entry.title });
  assert.deepEqual(result.merged.map(group => group.id), [entry.id]);
  assert.deepEqual(result.individual.flatMap(item => item.source_ids).sort(), [...ids].sort());
  assert.equal(new Set(result.individual.map(item => item.book)).size, 3);
  assert.ok(result.individual.every(item => item.title === entry.title));
  assert.equal(filterModel(next, { ...state, query: 'ZastarjeliNaslovZaProvjeru' }).individual.length, 0);
  assert.equal(filterModel(next, { ...state, query: 'ZastarjeliNaslovZaProvjeru' }).merged.length, 0);
  for (const id of ids) {
    const { title: previousTitle, searchIndex: previousIndex, ...previous } = model.originalMap.get(id);
    const { title: nextTitle, searchIndex: nextIndex, ...current } = next.originalMap.get(id);
    assert.deepEqual(current, previous);
  }
});

test('gospel selection filters individual outlines and never limits the merged outline', () => {
  for (const book of data.books) {
    const result = filterModel(model, { ...state, book: book.code });
    assert.equal(result.individual.length, model.books.get(book.code).items.length);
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
  assert.ok(interiorVerse.individual.every(i => i.references.some(r => r.book === 'MT' && r.chapter === 5 && r.start <= 9 && r.end >= 9)));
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
  assert.equal(filterModel(model, { ...state, chapter: '2' }).individual.length, model.individuals.length);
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

const verseSet = references => new Set(references.flatMap(ref => Array.from({ length: ref.end - ref.start + 1 }, (_, i) => `${ref.book}:${ref.chapter}:${ref.start + i}`)));

test('consecutive entries combine without changing Gospel order, chapter boundaries or verse coverage', () => {
  assert.equal(model.individuals.length, 795);
  for (const sourceBook of data.books) {
    const entries = model.books.get(sourceBook.code).items;
    assert.deepEqual(entries.flatMap(item => item.source_ids), sourceBook.items.map(item => item.id));
    for (const [index, item] of entries.entries()) {
      const sources = item.source_ids.map(id => model.originalMap.get(id));
      assert.equal(item.number, index + 1);
      assert.ok(sources.every(source => source.chapter === item.chapter && source.title === item.title));
      assert.deepEqual(verseSet(item.references), verseSet(sources));
      assert.ok(item.references.every(ref => new URL(ref.url).hash === '#verse-' + ref.start));
      const previous = entries[index - 1];
      assert.ok(!previous || previous.chapter !== item.chapter || previous.mergedId !== item.mergedId);
      for (const id of item.source_ids) assert.equal(model.sourceToIndividual.get(id), item.id);
    }
  }
  const matej = model.individuals.filter(item => item.mergedId === 'E-411' && item.book === 'MT');
  assert.equal(matej.length, 1);
  assert.deepEqual(matej[0].references.map(ref => [ref.chapter, ref.start, ref.end]), [[26, 1, 5]]);
  assert.equal(model.sourceToIndividual.get('MT-226'), matej[0].id);
  assert.equal(filterModel(model, { ...state, query: 'E-411' }).individual.length, 3);
});

test('visible merged references retain all primary and supplemental verses without duplication', () => {
  for (const group of model.groups) {
    const source = data.stages.flatMap(stage => stage.groups).find(item => item.id === group.id);
    assert.deepEqual(verseSet(group.references), verseSet([...source.references, ...(source.supplemental_references || [])]));
    const referenceVerseCount = group.references.reduce((sum, ref) => sum + ref.end - ref.start + 1, 0);
    assert.equal(verseSet(group.references).size, referenceVerseCount);
  }
});

test('distant entries and gaps between references are retained', () => {
  const source = (number, start) => ({ id: `MT-${number}`, number, chapter: 1, start, end: start, reference: `Mt 1,${start}`, source_url: `https://biblija.ks.hr/?book=evandelje-po-mateju&chapter=1#verse-${start}` });
  const items = [source(1, 1), source(2, 3), source(3, 4), source(4, 5)];
  const ref = item => ({ book: 'MT', chapter: 1, start: item.start, end: item.end, label: item.reference, url: item.source_url });
  const fixture = makeModel({ books: [{ code: 'MT', name: 'Matej', chapters: 1, items }], stages: [{ id: 1, groups: [
    { id: 'E-001', number: 1, title: 'A', source_ids: ['MT-1', 'MT-2', 'MT-4'], references: [items[0], items[1], items[3]].map(ref) },
    { id: 'E-002', number: 2, title: 'B', source_ids: ['MT-3'], references: [ref(items[2])] }
  ] }] });
  assert.deepEqual(fixture.individuals.map(item => item.title), ['A', 'B', 'A']);
  assert.deepEqual(fixture.individuals[0].references.map(r => [r.start, r.end]), [[1, 1], [3, 3]]);
  assert.equal(filterModel(fixture, { ...state, query: 'Mt 1,2' }).individual.length, 0);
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
