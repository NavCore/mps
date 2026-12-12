import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const file = new URL('../assets/data/evandelja.json', import.meta.url);
const data = JSON.parse(await readFile(file, 'utf8'));
data.filter_categories = [
  { id:'proslov', title:'Proslov', stage_ids:['ks-lk-s01'] },
  { id:'rodenje', title:'Rođenje i djetinjstvo', stage_ids:['ks-mt-s01','ks-lk-s02'] },
  { id:'priprava', title:'Priprava Isusova djelovanja', stage_ids:['ks-mk-s01','ks-lk-s03'] },
  { id:'galileja', title:'Galilejsko djelovanje, pouke i čudesa', stage_ids:['ks-mt-s02','ks-mt-s03','ks-mt-s04','ks-mt-s05','ks-mk-s02'] },
  { id:'putovanja', title:'Putovanja i put prema Jeruzalemu', stage_ids:['ks-mk-s03','ks-lk-s05','ks-iv-s03'] },
  { id:'blagdani', title:'Blagdani i Isusove objave', stage_ids:['ks-iv-s02','ks-iv-s04','ks-iv-s05','ks-iv-s06','ks-iv-s07'] },
  { id:'zavrsetak', title:'Završetak djelovanja i posljednje pouke', stage_ids:['ks-mt-s06','ks-mk-s04','ks-lk-s06','ks-lk-s07'] },
  { id:'muka-uskrsnuce', title:'Muka i uskrsnuće', stage_ids:['ks-mt-s07','ks-mk-s05','ks-lk-s08','ks-lk-s09','ks-iv-s08','ks-iv-s09'] }
];

const rank = new Map(data.groups.map((group,index) => [group.id,index]));
const bySource = new Map(data.groups.flatMap(group => group.source_ids.map(id => [id,group])));
const stageBySection = new Map(data.stages.flatMap(stage => stage.source_sections.map(section => [section.id,stage])));
const unified = new Map(data.stages.map(stage => [stage.id,new Set()]));
const boundaries = [], relocations = new Map();

// Unified filters follow the existing shared event order. A parallel placed
// outside its source section's block keeps its earlier/later shared placement.
// The individual Gospel section assignment is deliberately retained verbatim.
for (const book of data.books) {
  const sections = new Map();
  for (const item of (book.items || data.groups.flatMap(group => group.sources).filter(item => item.book === book.code).sort((a, b) => a.number - b.number))) {
    if (!sections.has(item.ks_section_id)) sections.set(item.ks_section_id,[]);
    sections.get(item.ks_section_id).push(bySource.get(item.id));
  }
  const blocks = [...sections].map(([id,groups]) => ({
    id, groups,
    // A source-specific passage must remain in its own section even when the
    // first parallel in that section has moved later in the shared sequence.
    start:Math.min(rank.get(groups[0].id), ...groups.filter(group => group.stage_ids.length === 1).map(group => rank.get(group.id)))
  }));
  for (const [index,block] of blocks.entries()) {
    const end = blocks[index+1]?.start ?? data.groups.length;
    assert.ok(block.start < end, 'Invalid source section boundary: ' + block.id);
    const stage = stageBySection.get(block.id);
    boundaries.push({ source_section_id:block.id, first_number:block.start+1, last_number:end });
    for (const group of block.groups) {
      if (rank.get(group.id) >= block.start && rank.get(group.id) < end) unified.get(stage.id).add(group.id);
      else relocations.set(block.id+':'+group.id,{ source_section_id:block.id, group_id:group.id, number:group.number });
    }
  }
}
const headingIds = data.filter_categories.flatMap(category => category.stage_ids);
assert.equal(headingIds.length,28);
assert.equal(new Set(headingIds).size,28);
assert.deepEqual(new Set(headingIds),new Set(data.stages.map(stage => stage.id)));
for (const stage of data.stages) stage.unified_group_ids = data.groups.filter(group => unified.get(stage.id).has(group.id)).map(group => group.id);
for (const group of data.groups) {
  group.unified_stage_ids = data.stages.filter(stage => unified.get(stage.id).has(group.id)).map(stage => stage.id);
  assert.ok(group.unified_stage_ids.length, 'Unassigned shared event: ' + group.id);
}
assert.deepEqual(unified.get('ks-mk-s01'),unified.get('ks-lk-s03'));
assert.equal(unified.get('ks-lk-s03').size,3);
assert.ok(!unified.get('ks-lk-s03').has('KS-G001'));
data.audit.unified_filter_sections = { rule:'Retain a source-section membership only within its block in the shared event order; original Gospel memberships are preserved.', boundaries, relocated_memberships:[...relocations.values()] };
data.version = '1.9.2';
await writeFile(file,JSON.stringify(data,null,2)+'\n');
const manifestFile = new URL('../assets/data/manifest.json', import.meta.url);
const manifest = JSON.parse(await readFile(manifestFile,'utf8'));
manifest.datasets.evandelja.version = data.version;
await writeFile(manifestFile,JSON.stringify(manifest,null,2)+'\n');
console.log(`Prepared ${data.filter_categories.length} categories, ${data.stages.length} headings and ${data.groups.length} shared events; ${relocations.size} relocated memberships.`);
