import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { makeModel, filterModel, initialState, normalize, resolveId, renderReference } from '../assets/js/evandelja-core.js';
import { renderPage, root, routes } from '../tools/render.mjs';
const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json', import.meta.url), 'utf8'));
const model = makeModel(data);
const state = { view:'merged', query:'', book:'', stage:'', chapter:'' };
const baptism = model.groups.find(g => g.ks_id === 'G008');

test('all 501 KS source units belong to exactly one of 277 shared entries', () => {
  assert.deepEqual(data.books.map(b => [b.code,b.chapters,b.items.length]), [['MT',28,163],['MK',16,98],['LK',24,168],['IV',21,72]]);
  assert.equal(model.originals.length,501);
  assert.equal(model.groups.length,277);
  assert.equal(model.originalToMerged.size,501);
  assert.equal(new Set(model.groups.flatMap(g=>g.source_ids)).size,501);
  assert.equal(new Set(model.groups.map(g=>g.id)).size,277);
  for(const [i,g] of model.groups.entries()) assert.equal(g.number,i+1);
  assert.equal(data.audit.chapter_audit.length,89);
});

test('30 original main sections become 28 distinct filter names, without duplicating entries', () => {
  assert.equal(model.stages.length,28);
  assert.equal(new Set(model.stages.map(s=>s.title)).size,28);
  assert.equal(model.stages.reduce((n,s)=>n+s.source_sections.length,0),30);
  const all=filterModel(model,state).merged;
  assert.equal(all.length,277);
  assert.equal(all.filter(g=>g.id===baptism.id).length,1);
  assert.equal(baptism.stageIds.size,3);
});

test('baptism is the same unique card under all three relevant main filters', () => {
  assert.equal(baptism.title,'Krštenje Isusovo | Isusovo krštenje');
  assert.deepEqual(baptism.references.map(r=>[r.label,r.original_title]),[
    ['Mt 3,13–17','Krštenje Isusovo'],['Mk 1,9–11','Isusovo krštenje'],['Lk 3,21–22','Isusovo krštenje']
  ]);
  for(const id of baptism.stageIds) {
    const found=filterModel(model,{...state,stage:id,query:'krstenje'}).merged;
    assert.deepEqual(found.map(g=>g.id),[baptism.id]);
    assert.equal(found[0],baptism);
  }
  assert.equal(filterModel(model,{...state,query:'krstenje'}).merged.length,1);
});

test('every main filter contains precisely its declared unique groups', () => {
  for(const stage of model.stages) {
    const actual=filterModel(model,{...state,stage:String(stage.id)}).merged.map(g=>g.id);
    assert.deepEqual(actual,[...new Set(stage.group_ids)]);
    assert.ok(actual.length>0);
  }
});

test('shared titles deduplicate exact originals and retain their different orderings', () => {
  for(const group of model.groups) {
    const originals=[...new Set(group.sources.map(s=>s.original_title.trim().replace(/\s+/g,' ')))];
    assert.deepEqual(group.title.split(' | '),originals);
  }
});

test('visible chip text contains chapter and verses; hover retains the Gospel-specific original', () => {
  const html=baptism.references.map(renderReference).join('');
  for(const r of baptism.references) {
    assert.ok(html.includes('<span class="ref-label">'+r.label+'</span>'));
    assert.ok(html.includes('title="'+r.original_title+'"'));
  }
  assert.equal((html.match(/class="ref"/g)||[]).length,3);
  assert.equal((html.match(/title="Isusovo krštenje"/g)||[]).length,2);
});

test('reference labels and titles are escaped rather than interpreted as HTML', () => {
  const html=renderReference({label:'Mt 1,1 <b>',original_title:'" onmouseover="bad',url:'https://biblija.ks.hr/'});
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(html.includes('&quot; onmouseover=&quot;bad'));
  assert.ok(!html.includes('title="" onmouseover='));
});

test('every one of 505 visible references has exactly one matching individual card', () => {
  const refs=model.groups.flatMap(g=>g.references);
  assert.equal(refs.length,505);
  assert.equal(model.individuals.length,505);
  assert.equal(model.individualMap.size,505);
  assert.equal(new Set(model.individuals.map(i=>i.referenceKey)).size,505);
  for(const item of model.individuals) {
    const g=model.groupMap.get(item.mergedId),r=item.references[0];
    assert.equal(item.title,g.title);
    assert.equal(item.original_title,r.original_title);
    assert.ok(g.references.includes(r));
    assert.ok(r.source_ids.every(id=>g.source_ids.includes(id)));
  }
});

test('cross-chapter sections retain links in both Biblical chapters', () => {
  const source=model.originals.find(s=>s.book==='MT'&&s.chapter===10&&s.start===40&&s.end_chapter===11);
  assert.ok(source);
  const cards=model.individuals.filter(i=>i.source_ids.includes(source.id));
  assert.deepEqual(cards.map(i=>[i.chapter,i.references[0].start,i.references[0].end]),[[10,40,42],[11,1,1]]);
  const found=filterModel(model,{...state,book:'MT',chapter:'11',query:'Mt11,1'}).individual;
  assert.ok(found.some(i=>i.source_ids.includes(source.id)));
});

test('original metadata and individual order are preserved without mutating source data', () => {
  const before=structuredClone(data);makeModel(data);assert.deepEqual(data,before);
  for(const book of model.books.values()) for(const [i,item] of book.items.entries()) {
    assert.equal(item.number,i+1);
    const prev=book.items[i-1];
    assert.ok(!prev||prev.chapter<item.chapter||prev.chapter===item.chapter&&prev.references[0].start<=item.references[0].start);
  }
  for(const source of model.originals) {
    const item=model.individualMap.get(model.sourceToIndividual.get(source.id));
    assert.ok(item&&item.book===source.book);
    assert.equal(item.mergedId,model.originalToMerged.get(source.id));
  }
});

test('missing and duplicate source mappings fail rather than silently dropping content', () => {
  const missing=structuredClone(data);missing.groups[0].source_ids=[];
  assert.throws(()=>makeModel(missing),/Incomplete/);
  const duplicate=structuredClone(data);duplicate.groups[1].source_ids.push(duplicate.groups[0].source_ids[0]);
  assert.throws(()=>makeModel(duplicate),/Invalid/);
});

test('Croatian search, noun inflections and interior verse searches still work', () => {
  assert.equal(normalize('ČĆŽŠĐ'),'cczsd');
  assert.deepEqual(filterModel(model,{...state,query:'učenici'}).merged.map(g=>g.id),filterModel(model,{...state,query:'ucenici'}).merged.map(g=>g.id));
  assert.ok(filterModel(model,{...state,query:'gubavac'}).merged.length);
  assert.ok(filterModel(model,{...state,query:'Mt6:9'}).individual.length);
  const inside=filterModel(model,{...state,query:'Mt 5,9'});
  assert.ok(inside.individual.length);
  assert.ok(inside.individual.every(i=>i.references.some(r=>r.book==='MT'&&r.chapter===5&&r.start<=9&&r.end>=9)));
  assert.equal(filterModel(model,{...state,query:'nepostojecarijec123'}).merged.length,0);
});

test('main filters and individual Gospel chapter filters remain independent', () => {
  for(const book of data.books) {
    const result=filterModel(model,{...state,book:book.code});
    assert.equal(result.merged.length,277);
    assert.equal(result.individual.length,model.books.get(book.code).items.length);
  }
  const result=filterModel(model,{...state,stage:[...baptism.stageIds][0],book:'IV',chapter:'2'});
  assert.ok(result.merged.some(g=>g.id===baptism.id));
  assert.ok(result.individual.length&&result.individual.every(i=>i.book==='IV'&&i.chapter===2));
  assert.equal(filterModel(model,{...state,chapter:'2'}).individual.length,505);
});

test('all 1386 old entry links resolve to an existing source or shared entry', () => {
  assert.equal(model.aliases.size,1386);
  for(const alias of model.aliases.keys()) {
    const id=resolveId(model,alias);
    assert.ok(model.groupMap.has(id)||model.originalMap.has(id),alias);
  }
  const oldBaptism=resolveId(model,'MT-014');
  assert.equal(model.originalMap.get(oldBaptism).original_title,'Krštenje Isusovo');
  assert.equal(model.originalToMerged.get(oldBaptism),baptism.id);
});

test('source URLs point to the intended chapter and verse', () => {
  for(const ref of model.groups.flatMap(g=>g.references)) {
    assert.ok(ref.chapter>0&&ref.start<=ref.end);
    const url=new URL(ref.url);
    assert.equal(url.hostname,'biblija.ks.hr');
    assert.equal(Number(url.searchParams.get('chapter')),ref.chapter);
    assert.equal(url.hash,'#verse-'+ref.start);
  }
});

test('URL state rejects invalid Gospel, chapter and main filters', () => {
  const parsed=initialState(model,new URLSearchParams('prikaz=zasebno&evandelje=MK&poglavlje=99&odjeljak=999'));
  assert.equal(parsed.chapter,'');assert.equal(parsed.stage,'');assert.equal(parsed.view,'individual');
  const valid=initialState(model,new URLSearchParams('odjeljak='+[...baptism.stageIds][0]));
  assert.ok(baptism.stageIds.has(valid.stage));
  assert.equal(initialState(model,new URLSearchParams('evandelje=MT&poglavlje=2')).book,'');
});

test('all formerly supplemental verses remain present after adopting KS sections', () => {
  const required=[['MK',1,7],['MK',1,8],['LK',21,8],['LK',21,11],['MK',14,26],['IV',19,18],['MT',27,37],['MK',15,26],['LK',23,38],['MT',27,35],['MK',15,24],['LK',23,34]];
  for(const [book,chapter,verse] of required) {
    assert.ok(model.individuals.some(i=>i.references.some(r=>r.book===book&&r.chapter===chapter&&r.start<=verse&&r.end>=verse)),[book,chapter,verse].join(':'));
  }
});

test('rendered pages contain no unresolved templates or missing public assets', async () => {
  for(const filename of routes.values()) {
    const html=await renderPage(filename);
    assert.ok(!/{{|{%/.test(html),filename);
    assert.ok(html.includes('lang="hr"'));
    assert.equal((html.match(/id="sadrzaj"/g)||[]).length,1);
    for(const match of html.matchAll(/(?:src|href|data-image)="(\/[^"?#]*)/g)) {
      if(routes.has(match[1]))continue;
      assert.ok(match[1].startsWith('/assets/'),'Unexpected local link '+match[1]);
      await access(path.join(root,match[1]));
    }
  }
});

