import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access, readdir } from 'node:fs/promises';
import path from 'node:path';
import { makeModel, filterModel, initialState, normalize, renderReference, resolveId } from '../assets/js/evandelja-core.js';
import { renderPage, root, routes } from '../tools/render.mjs';
const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json', import.meta.url), 'utf8'));
const source = JSON.parse(await readFile(new URL('./fixtures/ks-original-units.json', import.meta.url), 'utf8'));
const model = makeModel(data);
const state = { view:'merged', query:'', book:'', stage:'', chapter:'' };
const byKs = id => model.groups.find(g => g.ks_id === id);
const baptism = byKs('G008');
const refKey = r => [r.book,r.chapter,r.start,r.end,r.original_title].join(':');

test('501 original KS sections retain exact titles and ranges, each under one shared entry', () => {
  assert.equal(model.originals.length,501);
  assert.equal(model.originalToMerged.size,501);
  assert.equal(model.groups.length,324);
  assert.equal(new Set(model.groups.flatMap(g => g.source_ids)).size,501);
  const codes = {Mt:'MT',Mk:'MK',Lk:'LK',Iv:'IV'};
  for (const original of source.units) {
    const id = codes[original.book]+'-KS-'+original.id.split('-').at(-1);
    const actual = model.originalMap.get(id);
    assert.ok(actual,id);
    assert.deepEqual([actual.book,actual.chapter,actual.start,actual.end_chapter,actual.end,actual.original_title],
      [codes[original.book],original.start.c,original.start.v,original.end.c,original.end.v,original.title],id);
  }
});

test('one Proslov has both chips, and the former second group link still resolves', () => {
  const prologues = model.groups.filter(g => g.title==='PROSLOV');
  assert.equal(prologues.length,1);
  assert.equal(model.groups[0],prologues[0]);
  assert.deepEqual(prologues[0].references.map(r => r.label),['Lk 1,1–4','Iv 1,1–18']);
  assert.equal(resolveId(model,'KS-G224'),prologues[0].id);
});

test('one event order uses Mt Mk Lk Iv priority and includes every group once', () => {
  assert.deepEqual(data.event_order.gospel_priority,['MT','MK','LK','IV']);
  assert.equal(data.reading_orders,undefined);
  assert.equal(new Set(model.groups.map(g => g.id)).size,324);
  const mt = model.groups.filter(g => g.references.some(r => r.book==='MT'));
  let previous = 0;
  for (const group of mt) {
    const first = Math.min(...group.references.filter(r=>r.book==='MT').map(r=>r.chapter*1000+r.start));
    assert.ok(first>=previous,group.title);
    previous=first;
  }
  for (const group of model.groups) {
    const ranks=group.references.map(r=>['MT','MK','LK','IV'].indexOf(r.book));
    assert.deepEqual(ranks,[...ranks].sort((a,b)=>a-b));
  }
});

test('Proslov opens the list; both genealogies appear once at Matthew first placement', () => {
  assert.deepEqual(model.groups.slice(0,7).map(g=>g.ks_id),['G167','G001','G168','G169','G002','G170','G171']);
  assert.deepEqual(byKs('G001').references.map(r=>[r.book,r.chapter,r.start]),[['MT',1,1],['LK',3,23]]);
  assert.equal(model.groups.filter(g=>g.ks_id==='G001').length,1);
  const at=id=>model.groups.indexOf(byKs(id));
  for (const [before,after] of [['G001','G008'],['G174','G175'],['G175','G003'],['G003','G004'],['G049','G050'],['G227','G228'],['G228','G229']]) {
    assert.ok(at(before)<at(after),before+' must precede '+after);
  }
});

test('same heading for distinct healings remains separate', () => {
  const groups = model.groups.filter(g => g.title==='Ozdravljenje uzetoga');
  assert.equal(groups.length,2);
  assert.deepEqual(groups.map(g => [...g.bookCodes]).sort((a,b) => a.length-b.length),[['IV'],['MT','MK','LK']]);
});

test('30 original major sections retain 28 distinct headings and separate shared memberships', () => {
  assert.equal(model.stages.length,28);
  assert.equal(model.stages.reduce((n,s) => n+s.source_sections.length,0),30);
  assert.equal(new Set(model.stages.map(s => s.title)).size,28);
  for (const stage of model.stages) {
    const groups = filterModel(model,{...state,stage:stage.id}).merged;
    assert.equal(groups.length,new Set(groups.map(g => g.id)).size);
    assert.deepEqual(new Set(groups.map(g => g.id)),new Set(stage.unified_group_ids));
    const sectionIds = new Set(stage.source_sections.map(section => section.id));
    const originalGroups = model.groups.filter(group => group.sources.some(source => sectionIds.has(source.ks_section_id)));
    assert.deepEqual(new Set(originalGroups.map(group => group.id)),new Set(stage.group_ids));
  }
  assert.equal(model.stages.find(s => s.title==='PROSLOV').group_ids.length,1);
});

test('merged headings use one verbatim KS title and retain every alternative', () => {
  for (const g of model.groups) {
    assert.deepEqual(g.titles,[...new Set(g.sources.map(s => s.original_title))]);
    assert.equal(g.title,g.sources[0].original_title,g.id);
    assert.equal(g.title,g.references[0].original_title,g.id);
    for (const s of g.sources) assert.equal(s.title,s.original_title,s.id);
  }
  assert.equal(baptism.title,'Krštenje Isusovo');
  assert.equal(baptism.references.length,3);
  assert.equal(baptism.stageIds.size,3);
  for (const stage of baptism.stageIds) assert.equal(filterModel(model,{...state,stage,query:'krstenje'}).merged.filter(g => g.id===baptism.id).length,1);
});

test('505 reference chips each have one matching individual entry and the original title', () => {
  const refs = model.groups.flatMap(g => g.references);
  assert.equal(refs.length,505);
  assert.equal(model.individuals.length,505);
  assert.deepEqual(refs.map(refKey).sort(),model.individuals.map(i => refKey(i.references[0])).sort());
  assert.equal(new Set(model.individuals.map(i => i.id)).size,505);
  for (const item of model.individuals) {
    assert.equal(item.title,item.references[0].original_title);
    assert.equal(item.original_title,item.references[0].original_title);
  }
});

test('individual Gospel entries preserve canonical chapter order and every source link', () => {
  for (const book of model.books.values()) {
    let previous = 0;
    for (const [index,item] of book.items.entries()) {
      const r = item.references[0], at = r.chapter*1000+r.start;
      assert.ok(at>=previous,item.id);
      assert.equal(item.number,index+1);
      previous = at;
    }
  }
  for (const s of model.originals) assert.ok(model.individualMap.has(model.sourceToIndividual.get(s.id)),s.id);
});

test('cross-chapter units stay visible and searchable in both chapters', () => {
  const s = model.originals.find(s => s.book==='MT' && s.chapter===10 && s.start===40 && s.end_chapter===11);
  assert.deepEqual(model.individuals.filter(i => i.source_ids.includes(s.id)).map(i => i.chapter),[10,11]);
  assert.ok(filterModel(model,{...state,book:'MT',chapter:'11',query:'Mt 11,1'}).individual.some(i => i.source_ids.includes(s.id)));
});

test('custom tooltip data preserves original titles with visible verse text, escaping and no native title', () => {
  const html = baptism.references.map(renderReference).join('');
  assert.equal((html.match(/class="ref"/g)||[]).length,3);
  assert.equal((html.match(/data-ref-title="Isusovo krštenje"/g)||[]).length,2);
  for (const r of baptism.references) {
    const markup = renderReference(r);
    assert.ok(markup.includes(`<span class="ref-label">${r.label}</span>`));
    assert.ok(markup.includes(`data-ref-title="${r.original_title}"`));
    assert.ok(!/\stitle=/.test(markup));
  }
  const escaped = renderReference({book:'MT',label:'Mt 1,1 <b>',original_title:'" onmouseover="bad',url:'https://biblija.ks.hr/'});
  assert.ok(escaped.includes('&lt;b&gt;'));
  assert.ok(escaped.includes('&quot; onmouseover=&quot;bad'));
  assert.ok(!escaped.includes('data-ref-title="" onmouseover='));
});

test('all previous group and source aliases resolve to retained entries', () => {
  for (const alias of model.aliases.keys()) {
    const id = resolveId(model,alias);
    assert.ok(model.groupMap.has(id)||model.originalMap.has(id),alias);
  }
  assert.equal(model.originalToMerged.get(resolveId(model,'MT-014')),baptism.id);
});

test('all source URLs target the visible chapter and starting verse', () => {
  for (const r of model.groups.flatMap(g => g.references)) {
    const url = new URL(r.url);
    assert.equal(url.hostname,'biblija.ks.hr');
    assert.equal(Number(url.searchParams.get('chapter')),r.chapter);
    assert.equal(url.hash,'#verse-'+r.start);
    assert.ok(r.start<=r.end);
  }
});

test('Croatian search and interior verse search work in the event list', () => {
  assert.equal(normalize('ČĆŽŠĐ'),'cczsd');
  assert.equal(filterModel(model,{...state,query:'krštenje'}).merged.length,1);
  assert.ok(filterModel(model,{...state,query:'Mt 5,9'}).merged.some(g => g.ks_id==='G013'));
  assert.ok(filterModel(model,{...state,query:'gubavac'}).merged.length);
  assert.equal(filterModel(model,{...state,query:'nepostojeci123'}).merged.length,0);
});

test('independent filters and legacy URL parameters validate all input', () => {
  const selected = initialState(model,new URLSearchParams('redoslijed=MT&odjeljak='+[...baptism.stageIds][0]));
  assert.equal(selected.order,undefined);
  assert.ok(filterModel(model,selected).merged.includes(baptism));
  assert.equal(selected.categories.length,1);
  assert.equal(initialState(model,new URLSearchParams('redoslijed=LK')).order,undefined);
  assert.equal(initialState(model,new URLSearchParams('prikaz=zasebno&evandelje=MK&poglavlje=99')).chapter,'');
  assert.equal(filterModel(model,{...state,book:'IV',chapter:'2'}).merged.length,324);
  assert.ok(filterModel(model,{...state,book:'IV',chapter:'2'}).individual.every(i => i.book==='IV' && i.chapter===2));
});

test('invalid source mappings and entry IDs fail without silently dropping content', () => {
  const missing = structuredClone(data); missing.groups[0].source_ids=[];
  assert.throws(() => makeModel(missing),/Incomplete/);
  const duplicate = structuredClone(data); duplicate.groups[1].source_ids.push(duplicate.groups[0].source_ids[0]);
  assert.throws(() => makeModel(duplicate),/Invalid/);
  const broken = structuredClone(data); broken.groups[1].id=broken.groups[0].id;
  assert.throws(() => makeModel(broken),/Duplicate merged entry ID/);
  const before = structuredClone(data); makeModel(data); assert.deepEqual(data,before);
});

test('rendered pages have no unresolved templates, stale reader counts or missing assets', async () => {
  for (const filename of routes.values()) {
    const html = await renderPage(filename);
    assert.ok(!/{{|{%/.test(html),filename);
    assert.equal((html.match(/id="sadrzaj"/g)||[]).length,1);
    if (filename==='evandelja.html') { assert.ok(!html.includes('reading-order-select')); assert.ok(!html.includes('Osnova redoslijeda')); assert.ok(!/>277<|>515</.test(html)); }
    for (const match of html.matchAll(/(?:src|href|data-image)="(\/[^"?#]*)/g)) {
      if (routes.has(match[1])) continue;
      assert.ok(match[1].startsWith('/assets/'),match[1]);
      await access(path.join(root,match[1]));
    }
  }
});

test('packaged text files contain LF only and no UTF-8 BOM', async () => {
  const extensions = new Set(['.json','.js','.mjs','.py','.html','.css','.txt','.md','.yml']);
  async function visit(directory) {
    for (const entry of await readdir(directory,{withFileTypes:true})) {
      const file = path.join(directory,entry.name);
      if (entry.isDirectory()) await visit(file);
      else if (extensions.has(path.extname(file)) || entry.name==='.gitattributes') {
        const bytes = await readFile(file);
        assert.ok(!bytes.includes(Buffer.from('\r')),file);
        assert.ok(!bytes.subarray(0,3).equals(Buffer.from([239,187,191])),file);
      }
    }
  }
  await visit(root);
});

test('distinct passages keep their own KS titles while intact KS units remain whole', () => {
  const expected = [
    ['Mt 7,15–20','Lažni proroci'],
    ['Mt 12,33–37','»Iz obilja srca usta govore«'],
    ['Lk 6,43–45','Stablo se pozna po plodovima'],
    ['Mt 13,44–46','Blago i dragocjeni biser'],
    ['Mt 22,1–14','Prispodoba o svadbenoj gozbi'],
    ['Lk 14,15–24','Prispodoba o uzvanicima'],
    ['Mt 25,14–30','Prispodoba o talentima'],
    ['Lk 19,11–27','Prispodoba o mnama']
  ];
  for (const [label,title] of expected) {
    const matches = model.groups.filter(g=>g.references.some(r=>r.label===label));
    assert.equal(matches.length,1,label);
    assert.equal(matches[0].title,title);
    assert.equal(matches[0].references.length,1);
  }
  const sower = model.groups.find(g=>g.title==='Sijač');
  assert.deepEqual(sower.references.map(r=>r.label),['Mt 13,3–9','Mk 4,3–9','Lk 8,4–8']);
});

test('separate KS headings from one Gospel never share a merged card', () => {
  for (const group of model.groups) {
    assert.equal(new Set(group.sources.map(source => source.book)).size, group.sources.length, group.id);
  }
  const healings = model.groups.find(group => group.title === 'Druga ozdravljenja' &&
    group.references.some(ref => ref.label === 'Mk 1,32–34'));
  assert.deepEqual(healings.references.map(ref => ref.label), ['Mk 1,32–34']);
  const discipleship = byKs('G092');
  const mark = discipleship.references.filter(ref => ref.book === 'MK');
  assert.deepEqual(mark.map(ref => ref.label), ['Mk 8,34–38', 'Mk 9,1']);
  assert.deepEqual(mark[0].source_ids, mark[1].source_ids);
  assert.equal(mark[0].original_title, mark[1].original_title);
});
