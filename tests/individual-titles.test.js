import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeModel, filterModel } from '../assets/js/evandelja-core.js';

const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json',import.meta.url),'utf8'));
const model = makeModel(data);
const state = { view:'individual',query:'',book:'',chapter:'',categories:[] };

test('each of 505 individual cards uses a title from its own Gospel source', () => {
  for (const item of model.individuals) {
    const ownSources = item.source_ids.map(id => model.originalMap.get(id));
    assert.ok(ownSources.length,item.id);
    assert.ok(ownSources.every(source => source.book === item.book),item.id);
    assert.ok(ownSources.some(source => source.original_title === item.title),item.id);
    assert.equal(item.title,item.references[0].original_title,item.id);
  }
  for (const group of data.groups) for (const original of group.sources) {
    assert.equal(model.originalMap.get(original.id).title,original.title,original.id);
  }
});

test('genealogies and baptism retain individual names while their shared titles stay combined', () => {
  const genealogy = model.groups.find(group => group.ks_id === 'G001');
  assert.equal(genealogy.title,'Kraljevsko rodoslovlje Isusovo | Zakonsko podrijetlo Isusovo');
  assert.deepEqual(model.individuals.filter(item => item.mergedId === genealogy.id).map(item => [item.book,item.title]),[
    ['MT','Kraljevsko rodoslovlje Isusovo'],['LK','Zakonsko podrijetlo Isusovo']
  ]);
  const baptism = model.groups.find(group => group.ks_id === 'G008');
  assert.equal(baptism.title,'Krštenje Isusovo | Isusovo krštenje');
  assert.deepEqual(model.individuals.filter(item => item.mergedId === baptism.id).map(item => [item.book,item.title]),[
    ['MT','Krštenje Isusovo'],['MK','Isusovo krštenje'],['LK','Isusovo krštenje']
  ]);
});

test('individual title search cannot match a parallel title belonging only to another Gospel', () => {
  const lukeTitle = { ...state,query:'Zakonsko podrijetlo Isusovo' };
  assert.equal(filterModel(model,{ ...lukeTitle,book:'MT' }).individual.length,0);
  const luke = filterModel(model,{ ...lukeTitle,book:'LK' }).individual;
  assert.equal(luke.length,1);
  assert.equal(luke[0].title,'Zakonsko podrijetlo Isusovo');
  const shared = filterModel(model,lukeTitle).merged;
  assert.equal(shared.length,1);
  assert.equal(shared[0].ks_id,'G001');
});
