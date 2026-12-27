import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeModel, filterModel, initialState, stateParams, toggleCategory, normalizeCategories, headingBooks, evandeljeNames, renderMainTitle } from '../assets/js/evandelja-core.js';

const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json',import.meta.url),'utf8'));
const model = makeModel(data);
const state = { view:'merged', query:'', book:'', chapter:'', categories:[] };
const ids = rows => rows.map(row => row.id);

test('eight categories contain all 28 distinct main headings exactly once', () => {
  assert.equal(model.categories.length,8);
  const headings = model.categories.flatMap(category => category.stage_ids);
  assert.equal(headings.length,28);
  assert.equal(new Set(headings).size,28);
  assert.deepEqual(new Set(headings),new Set(model.stages.map(stage => stage.id)));
  for (const category of model.categories) {
    const expected = new Set(category.stage_ids.flatMap(id => model.stageMap.get(id).unified_group_ids));
    const actual = filterModel(model,{ ...state,categories:[category.id] }).merged;
    assert.deepEqual(new Set(ids(actual)),expected);
    assert.deepEqual(ids(actual),ids(model.groups.filter(group => expected.has(group.id))));
  }
  assert.equal(filterModel(model,state).merged.length,323);
  assert.ok(model.groups.every(group => group.categoryIds.size));
});

test('shared preparation contains three events; Luke genealogy keeps its original individual section', () => {
  const rows = filterModel(model,{ ...state,categories:['priprava'] }).merged;
  assert.deepEqual(rows.map(row => row.ks_id),['G007','G008','G009']);
  const genealogy = model.groups.find(group => group.ks_id === 'G001');
  assert.ok(!genealogy.stageIds.has('ks-lk-s03'));
  assert.ok(genealogy.categoryIds.has('rodenje'));
  const luke = filterModel(model,{ ...state,book:'LK',chapter:'3' }).individual;
  const originalGenealogy = luke.find(item => item.mergedId === genealogy.id);
  assert.equal(originalGenealogy.sectionId,'Lk-S03');
  assert.equal(model.sectionMap.get(originalGenealogy.sectionId).title,'II. PRIPRAVA ISUSOVA DJELOVANJA');
  assert.deepEqual(model.stagePeers.get('ks-lk-s03'),['ks-lk-s03','ks-mk-s01']);
});

test('multiple categories use OR and keep shared cards once in the existing event order', () => {
  const a = filterModel(model,{ ...state,categories:['priprava'] }).merged;
  const b = filterModel(model,{ ...state,categories:['galileja'] }).merged;
  const wanted = new Set(ids([...a,...b]));
  assert.ok(a.some(group => b.includes(group)));
  const actual = filterModel(model,{ ...state,categories:['priprava','galileja'] }).merged;
  assert.equal(actual.length,wanted.size);
  assert.deepEqual(ids(actual),ids(model.groups.filter(group => wanted.has(group.id))));
  assert.equal(actual.filter(group => group.ks_id === 'G008').length,1);
  const searched = filterModel(model,{ ...state,categories:['priprava','galileja'],query:'krštenje' }).merged;
  assert.equal(searched.length,1);
  assert.equal(searched[0].ks_id,'G008');
  assert.equal(filterModel(model,{ ...state,categories:['rodenje'],query:'krštenje' }).merged.length,0);
});

test('SVE and removal of the last category restore the entire list', () => {
  let selected = toggleCategory(model,[],'priprava');
  assert.deepEqual(selected,['priprava']);
  selected = toggleCategory(model,selected,'galileja');
  assert.deepEqual(selected,['priprava','galileja']);
  selected = toggleCategory(model,selected,'priprava');
  assert.deepEqual(selected,['galileja']);
  selected = toggleCategory(model,selected,'galileja');
  assert.deepEqual(selected,[]);
  assert.equal(filterModel(model,{ ...state,categories:selected }).merged.length,323);
  assert.deepEqual(toggleCategory(model,['priprava','galileja'],''),[]);
  assert.deepEqual(toggleCategory(model,['priprava'],'invalid'),['priprava']);
  assert.deepEqual(normalizeCategories(model,['invalid','galileja','priprava','galileja']),['priprava','galileja']);
});

test('category URLs survive reload, validate input and accept previous heading links', () => {
  const actual = { ...state,categories:['priprava','galileja'],query:'krštenje' };
  const params = stateParams(actual);
  assert.deepEqual(params.getAll('grupa'),actual.categories);
  assert.deepEqual(initialState(model,params),actual);
  assert.deepEqual(initialState(model,new URLSearchParams('grupa=invalid&grupa=priprava&grupa=priprava')).categories,['priprava']);
  assert.deepEqual(initialState(model,new URLSearchParams('odjeljak=ks-lk-s03')).categories,['priprava']);
  assert.deepEqual(initialState(model,new URLSearchParams()).categories,[]);
  const individual = { ...actual,view:'individual',book:'LK',chapter:'3' };
  const individualParams = stateParams(individual);
  assert.ok(!individualParams.has('grupa'));
  const reloaded = initialState(model,individualParams);
  assert.equal(reloaded.book,'LK');
  assert.equal(reloaded.chapter,'3');
  assert.equal(filterModel(model,individual).individual.length,filterModel(model,{ ...individual,categories:[] }).individual.length);
});

test('main-heading tooltips identify every source Gospel and escape text', () => {
  assert.deepEqual(headingBooks(model.stageMap.get('ks-mk-s02')),['MK','LK']);
  assert.deepEqual(headingBooks(model.stageMap.get('ks-lk-s01')),['LK','IV']);
  assert.deepEqual(evandeljeNames(['MK','LK']),['Evanđelje po Marku','Evanđelje po Luki']);
  for (const stage of model.stages) {
    const html = renderMainTitle(stage);
    assert.ok(html.includes('data-heading-books="'+headingBooks(stage).join(',')+'"'));
    assert.ok(!/\stitle=/.test(html));
    assert.ok(html.includes('type="button"'));
  }
  const html = renderMainTitle({ title:'<img onerror="bad">',source_sections:[{book:'MT'}] });
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;img onerror=&quot;bad&quot;&gt;'));
});
