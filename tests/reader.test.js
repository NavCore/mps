import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json', import.meta.url), 'utf8'));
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

test('every visible chip has exactly one individual entry with the same title and reference', () => {
  const keys = model.groups.flatMap(group => group.references.map(ref => [group.id, ref.book, ref.chapter, ref.start, ref.end].join(':')));
  assert.equal(keys.length, 805);
  assert.equal(model.individuals.length, keys.length);
  assert.deepEqual(new Set(model.individuals.map(item => item.referenceKey)), new Set(keys));
  assert.equal(model.individualMap.size, 805);
  for (const book of model.books.values()) {
    const entries = book.items;
    for (const [index, item] of entries.entries()) {
      const group = model.groupMap.get(item.mergedId);
      assert.equal(item.number, index + 1);
      assert.equal(item.title, group.title);
      assert.equal(item.references.length, 1);
      assert.deepEqual(item.references[0], group.references.find(ref => [group.id, ref.book, ref.chapter, ref.start, ref.end].join(':') === item.referenceKey));
      assert.ok(item.references.every(ref => new URL(ref.url).hash === '#verse-' + ref.start));
      const previous = entries[index - 1];
      assert.ok(!previous || previous.chapter < item.chapter || (previous.chapter === item.chapter && previous.references[0].start <= item.references[0].start));
    }
  }
  assert.deepEqual(verseSet(model.individuals.flatMap(item => item.references)), verseSet(model.originals));
  for (const source of model.originals) {
    const target = model.individualMap.get(model.sourceToIndividual.get(source.id));
    assert.ok(target);
    assert.equal(target.book, source.book);
    assert.equal(target.mergedId, model.originalToMerged.get(source.id));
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
  assert.deepEqual(fixture.individuals.map(item => item.title), ['A', 'A', 'B', 'A']);
  assert.deepEqual(fixture.individuals.slice(0,2).map(item => [item.references[0].start, item.references[0].end]), [[1, 1], [3, 3]]);
  assert.equal(filterModel(fixture, { ...state, query: 'Mt 1,2' }).individual.length, 0);
});

test('all ten formerly unmatched references in the six affected sections are retained', () => {
  const expected = [
    [35, 'MK', 1, 7, 8], [397, 'LK', 21, 8, 11], [459, 'MK', 14, 26, 26], [482, 'IV', 19, 18, 18],
    [483, 'MT', 27, 37, 37], [483, 'MK', 15, 26, 26], [483, 'LK', 23, 38, 38],
    [484, 'MT', 27, 35, 35], [484, 'MK', 15, 24, 24], [484, 'LK', 23, 34, 34]
  ];
  for (const [number, book, chapter, start, end] of expected) {
    const group = model.groups.find(group => group.number === number);
    const matches = model.individuals.filter(item => item.mergedId === group.id && item.book === book && item.references[0].chapter === chapter && item.references[0].start === start && item.references[0].end === end);
    assert.equal(matches.length, 1);
    assert.equal(matches[0].title, group.title);
  }
  assert.deepEqual([...model.books.values()].map(book => book.items.length), [234, 141, 246, 184]);
});

test('individual ranges follow the canonical topic instead of their broader legacy source ranges', () => {
  for (const [number, book, start, end] of [[396, 'LK', 7, 7], [424, 'MK', 27, 31], [480, 'IV', 16, 17]]) {
    const group = model.groups.find(group => group.number === number);
    const entry = model.individuals.find(item => item.mergedId === group.id && item.book === book);
    assert.deepEqual([entry.references[0].start, entry.references[0].end], [start, end]);
  }
});

test('renaming a section also updates entries that previously existed only as supplemental references', () => {
  const renamed = structuredClone(data);
  const group = renamed.stages.flatMap(stage => stage.groups).find(group => group.number === 35);
  group.title = 'NoviZajednickiNaslovProvjera';
  const next = makeModel(renamed);
  const found = filterModel(next, { ...state, query: group.title });
  assert.equal(found.merged.length, 1);
  assert.deepEqual(new Set(found.individual.map(item => item.book)), new Set(['MT', 'MK', 'LK']));
  assert.ok(found.individual.every(item => item.title === group.title));
  const mark = found.individual.find(item => item.book === 'MK');
  assert.equal(next.individualMap.get(mark.id), mark);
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
