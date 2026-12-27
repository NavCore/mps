export function normalize(value) {
  return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[–—]/g, '-').replace(/:/g, ',');
}
function indexText(values) {
  const text = normalize(values.join(' '));
  return text + ' ' + text.replace(/\s+/g, '');
}
function queryTokens(query) {
  return normalize(query).trim().split(/\s+/).filter(Boolean).map(token => {
    // Small inflection allowance: gubavac/gubavca, slijepac/slijepca.
    if (token.length >= 6 && token.endsWith('ac') && /^\p{L}+$/u.test(token)) return token.slice(0, -2);
    return token;
  });
}
function mergeReferences(references) {
  const codes = ['MT', 'MK', 'LK', 'IV'];
  const abbreviations = { MT: 'Mt', MK: 'Mk', LK: 'Lk', IV: 'Iv' };
  const merged = [];
  for (const ref of [...references].sort((a, b) => codes.indexOf(a.book) - codes.indexOf(b.book) || a.chapter - b.chapter || a.start - b.start)) {
    const reference = { ...ref, source_ids: ref.source_ids ? [...ref.source_ids] : undefined, url: ref.url || ref.source_url };
    const last = merged.at(-1);
    if (last && last.book === reference.book && last.chapter === reference.chapter &&
        (last.original_title || '') === (reference.original_title || '') && reference.start <= last.end + 1) {
      last.end = Math.max(last.end, reference.end);
      if (last.source_ids || reference.source_ids) last.source_ids = [...new Set([...(last.source_ids || []), ...(reference.source_ids || [])])];
    } else merged.push(reference);
  }
  return merged.map(reference => ({ ...reference, label: `${abbreviations[reference.book]} ${reference.chapter},${reference.start}${reference.end === reference.start ? '' : '–' + reference.end}` }));
}
export function makeModel(data) {
  const originals = data.schemaVersion === 3
    ? data.groups.flatMap(group => group.sources.map(item => ({ ...item, bookName: data.books.find(book => book.code === item.book).name })))
    : data.books.flatMap(book => book.items.map(item => ({ ...item, book: book.code, bookName: book.name })));
  const originalMap = new Map(originals.map(item => [item.id, item]));
  const originalToMerged = new Map();
  const groupRows = data.groups || data.stages.flatMap(stage => stage.groups.map(group => ({ ...group, stage_ids: [String(stage.id)] })));
  const groups = groupRows.map(group => {
    const sources = group.source_ids.map(id => {
      const source = originalMap.get(id);
      if (!source || originalToMerged.has(id)) throw new Error('Invalid source mapping: ' + id);
      originalToMerged.set(id, group.id);
      // Keep each Evandelje's own title; only the shared event combines titles.
      source.original_title ||= source.title || group.title;
      source.searchIndex = indexText([source.title, source.original_title, source.reference, source.id]);
      return source;
    });
    const references = mergeReferences([...group.references, ...(group.supplemental_references || [])]);
    return { ...group, references, stage: String((group.stage_ids || [group.stage])[0]), stageIds: new Set((group.unified_stage_ids || group.stage_ids || [group.stage]).map(String)), sources, bookCodes: new Set(references.map(ref => ref.book)), searchIndex: indexText([group.title, group.id, group.number, ...references.map(ref => ref.label), ...sources.flatMap(source => [source.title, source.reference])]) };
  });
  if (originalToMerged.size !== originals.length) throw new Error('Incomplete source mapping');
  const sourceToIndividual = new Map();
  const referenceKeys = new Set();
  const entries = groups.flatMap(group => group.references.map(reference => {
    const referenceKey = [group.id, reference.book, reference.chapter, reference.start, reference.end, reference.original_title || group.title].join(':');
    if (referenceKeys.has(referenceKey)) throw new Error('Duplicate visible reference: ' + referenceKey);
    referenceKeys.add(referenceKey);
    const sources = reference.source_ids ? reference.source_ids.map(id => originalMap.get(id)).filter(Boolean) : group.sources.filter(source => source.book === reference.book && source.chapter === reference.chapter && source.start <= reference.end && source.end >= reference.start);
    const id = sources.find(source => !sourceToIndividual.has(source.id))?.id || `${reference.book}-${group.id}-${reference.chapter}-${reference.start}`;
    for (const source of sources) if (!sourceToIndividual.has(source.id)) sourceToIndividual.set(source.id, id);
    const originalTitle = reference.original_title || sources[0]?.original_title;
    if (!originalTitle) throw new Error('Missing individual Evandelje title: ' + referenceKey);
    return { id, referenceKey, book: reference.book, bookName: data.books.find(book => book.code === reference.book).name, chapter: reference.chapter, sectionId: sources[0]?.ks_section_id, title: originalTitle, original_title: originalTitle, mergedId: group.id, mergedNumber: group.number, source_ids: sources.map(source => source.id), references: [reference] };
  }));
  if (sourceToIndividual.size !== originals.length) throw new Error('Missing legacy source links');
  const books = new Map(data.books.map(book => {
    // Both views use the same visible references, including formerly supplemental ones.
    const items = entries.filter(item => item.book === book.code).sort((a, b) => (a.references[0].bookOrder - b.references[0].bookOrder || 0) || a.chapter - b.chapter || a.references[0].start - b.references[0].start || a.mergedNumber - b.mergedNumber || a.references[0].end - b.references[0].end);
    for (const [index, item] of items.entries()) {
      item.number = index + 1;
      item.searchIndex = indexText([item.title, item.mergedId, item.number, ...item.references.map(ref => ref.label), ...item.source_ids]);
    }
    return [book.code, { ...book, items }];
  }));
  const individuals = [...books.values()].flatMap(book => book.items);
  const individualMap = new Map(individuals.map(item => [item.id, item]));
  if (individualMap.size !== individuals.length) throw new Error('Duplicate individual entry ID');
  const groupMap = new Map(groups.map(group => [group.id, group]));
  if (groupMap.size !== groups.length) throw new Error('Duplicate merged entry ID');
  const stages = data.stages.map(stage => ({ ...stage, id: String(stage.id) }));
  const stageMap = new Map(stages.map(stage => [stage.id, stage]));
  const sameContent = new Map();
  // Compare the complete result cards, independent of the wording of headings.
  // Partial overlaps (or similarly named headings) never create a linked pair.
  for (const stage of stages) {
    const ids = groups.filter(group => group.stageIds.has(stage.id)).map(group => group.id).sort();
    const key = ids.length ? JSON.stringify(ids) : JSON.stringify(['empty', stage.id]);
    if (!sameContent.has(key)) sameContent.set(key, []);
    sameContent.get(key).push(stage.id);
  }
  const stagePeers = new Map([...sameContent.values()].flatMap(ids => ids.map(id => [id, ids])));
  const categories = (data.filter_categories || []).map(category => ({ ...category, stageIds: new Set(category.stage_ids) }));
  const categoryMap = new Map(categories.map(category => [category.id, category]));
  const sectionMap = new Map(stages.flatMap(stage => stage.source_sections.map(section => [section.id, section])));
  for (const group of groups) group.categoryIds = new Set(categories.filter(category => [...group.stageIds].some(id => category.stageIds.has(id))).map(category => category.id));
  return { books, originals, originalMap, originalToMerged, groups, groupMap, stages, stageMap, stagePeers, categories, categoryMap, sectionMap, aliases: new Map(Object.entries(data.legacy_aliases || {})), individuals, individualMap, sourceToIndividual };
}
export function normalizeCategories(model, ids) {
  const selected = new Set(ids);
  return model.categories.filter(category => selected.has(category.id)).map(category => category.id);
}
export function toggleCategory(model, ids, id) {
  if (!id) return []; // SVE clears the selection.
  const selected = new Set(normalizeCategories(model, ids));
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  return normalizeCategories(model, [...selected]);
}
export function filterModel(model, state) {
  const terms = queryTokens(state.query);
  // A reference also matches verses inside a larger item, e.g. Mt 5,9
  // must find the Beatitudes in Mt 5,3–12.
  const reference = normalize(state.query).trim().match(/^(mt|matej|mk|marko|lk|luka|iv|ivan)\.?\s*(\d{1,2})(?:\s*,\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?$/);
  const bookCodes = { mt:'MT', matej:'MT', mk:'MK', marko:'MK', lk:'LK', luka:'LK', iv:'IV', ivan:'IV' };
  const referenceMatches = ref => ref.book === bookCodes[reference[1]] && ref.chapter === Number(reference[2]) && (!reference[3] || (ref.start <= Number(reference[4] || reference[3]) && ref.end >= Number(reference[3])));
  const matches = item => reference ? (item.references || [item]).some(referenceMatches) : terms.every(term => item.searchIndex.includes(term));
  const categories = normalizeCategories(model, state.categories || []);
  const merged = model.groups.filter(group => (!categories.length || categories.some(id => group.categoryIds.has(id))) && (!state.stage || group.stageIds.has(String(state.stage))) && matches(group));
  const individual = model.individuals.filter(item => (!state.book || item.book === state.book) && (!state.book || !state.chapter || item.chapter === Number(state.chapter)) && matches(item));
  return { merged, individual };
}
export function initialState(model, params) {
  const view = (params.get('prikaz') === 'zasebno' || model.books.has(params.get('evandelje'))) ? 'individual' : 'merged';
  const book = view === 'individual' && model.books.has(params.get('evandelje')) ? params.get('evandelje') : '';
  const max = book ? model.books.get(book).chapters : 0;
  const chapter = params.get('poglavlje') || '';
  const legacyStages = params.getAll('odjeljak');
  const selected = params.has('grupa') ? params.getAll('grupa') : model.categories.filter(category => legacyStages.some(id => category.stageIds.has(id))).map(category => category.id);
  return { view, query: (params.get('q') || '').slice(0, 250), book, categories: normalizeCategories(model, selected), chapter: book && /^\d+$/.test(chapter) && Number(chapter) > 0 && Number(chapter) <= max ? chapter : '' };
}
export function stateParams(state) {
  const params = new URLSearchParams();
  if (state.view === 'individual') {
    params.set('prikaz', 'zasebno');
    if (state.book) params.set('evandelje', state.book);
    if (state.chapter && state.book) params.set('poglavlje', state.chapter);
  } else {
    for (const id of state.categories) params.append('grupa', id);
  }
  if (state.query.trim()) params.set('q', state.query.trim());
  return params;
}
export function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
export function headingBooks(stage) {
  return ['MT','MK','LK','IV'].filter(code => stage.source_sections.some(section => section.book === code));
}
export function evandeljeNames(codes) {
  const names = { MT:'Evanđelje po Mateju', MK:'Evanđelje po Marku', LK:'Evanđelje po Luki', IV:'Evanđelje po Ivanu' };
  return codes.map(code => names[code]).filter(Boolean);
}
export function evandeljePassageTitles(references) {
  const titles = new Map();
  for (const ref of references) {
    const title = ref.original_title.trim();
    const key = title.toLocaleLowerCase('hr').replace(/\s+/g, ' ');
    if (!titles.has(key)) titles.set(key, { title, books: new Set() });
    titles.get(key).books.add(ref.book);
  }
  return [...titles.values()];
}
export function renderMainTitle(stage) {
  const codes = headingBooks(stage);
  return `<button type="button" class="main-source-title" data-heading-books="${codes.join(',')}" aria-label="${escapeHtml(stage.title + ' — ' + evandeljeNames(codes).join('; '))}">${escapeHtml(stage.title)}</button>`;
}

export function resolveId(model, id) {
  const visited = new Set();
  while (model.aliases.has(id) && !visited.has(id)) {
    visited.add(id); id = model.aliases.get(id);
  }
  return id;
}
export function renderReference(ref, { sectionTitles = [] } = {}) {
  const label = ref.label || ref.reference, title = ref.original_title || ref.title || '';
  const sections = sectionTitles.join(' · ');
  const sectionAttribute = sections ? ` data-ref-section="${escapeHtml(sections)}"` : '';
  return `<a class="ref" href="${escapeHtml(ref.url || ref.source_url)}" data-ref-title="${escapeHtml(title)}" data-ref-label="${escapeHtml(label)}" data-ref-book="${escapeHtml(ref.book)}"${sectionAttribute} aria-label="${escapeHtml(label + (title ? ' — ' + title : ''))}" target="_blank" rel="noopener noreferrer"><span class="ref-label">${escapeHtml(label)}</span><span class="external" aria-hidden="true">↗</span></a>`;
}
