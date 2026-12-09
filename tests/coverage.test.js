import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { makeModel, filterModel } from '../assets/js/evandelja-core.js';

const data = JSON.parse(await readFile(new URL('../assets/data/evandelja.json',import.meta.url),'utf8'));
const model = makeModel(data);

// Conventional last verse numbers, including numbers absent from the KS text.
// Checking the complete numerical range also covers every verse present in KS.
const lastVerses = {
  MT:[25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20],
  MK:[45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20],
  LK:[80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53],
  IV:[51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25]
};

test('SVE reference ranges cover all 89 Gospel chapters from first to last verse without gaps', () => {
  const refs = filterModel(model,{view:'merged',categories:[],query:''}).merged.flatMap(group => group.references);
  let chapters = 0;
  for (const [book,ends] of Object.entries(lastVerses)) {
    assert.equal(model.books.get(book).chapters,ends.length);
    for (const [index,end] of ends.entries()) {
      const chapter = index+1, covered = new Set();
      for (const ref of refs.filter(ref => ref.book === book && ref.chapter === chapter)) {
        assert.ok(ref.start >= 1 && ref.end <= end,ref.label);
        for (let verse=ref.start;verse<=ref.end;verse++) covered.add(verse);
      }
      for (let verse=1;verse<=end;verse++) assert.ok(covered.has(verse),`Uncovered verse: ${book} ${chapter},${verse}`);
      const sourceAudit = data.audit.chapter_audit.find(row => row.book === book && row.chapter === chapter);
      assert.ok(sourceAudit);
      assert.deepEqual(sourceAudit.uncovered_source_verses,[]);
      chapters++;
    }
  }
  assert.equal(chapters,89);
});
