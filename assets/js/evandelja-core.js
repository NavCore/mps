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
  const originals = data.books.flatMap(book => book.items.map(item => ({ ...item, book: book.code, bookName: book.name })));
  const originalMap = new Map(originals.map(item => [item.id, item]));
  const originalToMerged = new Map();
  const groupRows = data.groups || data.stages.flatMap(stage => stage.groups.map(group => ({ ...group, stage_ids: [String(stage.id)] })));
  const groups = groupRows.map(group => {
    const sources = group.source_ids.map(id => {
      const source = originalMap.get(id);
      if (!source || originalToMerged.has(id)) throw new Error('Invalid source mapping: ' + id);
      originalToMerged.set(id, group.id);
      // The merged outline owns the title in both views and their search results.
      source.original_title ||= source.title || group.title;
      source.title = group.title;
      source.searchIndex = indexText([source.title, source.original_title, source.reference, source.id]);
      return source;
    });
    const references = mergeReferences([...group.references, ...(group.supplemental_references || [])]);
    return { ...group, references, stage: String((group.stage_ids || [group.stage])[0]), stageIds: new Set((group.stage_ids || [group.stage]).map(String)), sources, bookCodes: new Set(references.map(ref => ref.book)), searchIndex: indexText([group.title, group.id, ...references.map(ref => ref.label), ...sources.flatMap(source => [source.title, source.reference])]) };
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
    return { id, referenceKey, book: reference.book, bookName: data.books.find(book => book.code === reference.book).name, chapter: reference.chapter, title: group.title, original_title: reference.original_title || group.title, mergedId: group.id, mergedNumber: group.number, source_ids: sources.map(source => source.id), references: [reference] };
  }));
  if (sourceToIndividual.size !== originals.length) throw new Error('Missing legacy source links');
  const books = new Map(data.books.map(book => {
    // Both views use the same visible references, including formerly supplemental ones.
    const items = entries.filter(item => item.book === book.code).sort((a, b) => a.chapter - b.chapter || a.references[0].start - b.references[0].start || a.mergedNumber - b.mergedNumber || a.references[0].end - b.references[0].end);
    for (const [index, item] of items.entries()) {
      item.number = index + 1;
      item.searchIndex = indexText([item.title, item.mergedId, ...item.references.map(ref => ref.label), ...item.source_ids]);
    }
    return [book.code, { ...book, items }];
  }));
  const individuals = [...books.values()].flatMap(book => book.items);
  const individualMap = new Map(individuals.map(item => [item.id, item]));
  if (individualMap.size !== individuals.length) throw new Error('Duplicate individual entry ID');
  const groupMap = new Map(groups.map(group => [group.id, group]));
  const readingOrders = new Map(Object.entries(data.reading_orders || {}).map(([book, ids]) => {
    if (!books.has(book) || ids.length !== groups.length || new Set(ids).size !== groups.length || ids.some(id => !groupMap.has(id))) throw new Error('Invalid reading order: ' + book);
    return [book, ids.map(id => groupMap.get(id))];
  }));
  const defaultReadingOrder = data.default_reading_order || 'LK';
  if (readingOrders.size && !readingOrders.has(defaultReadingOrder)) throw new Error('Missing default reading order');
  return { books, originals, originalMap, originalToMerged, groups, groupMap, readingOrders, defaultReadingOrder, stages: data.stages, aliases: new Map(Object.entries(data.legacy_aliases || {})), individuals, individualMap, sourceToIndividual };
}
export function filterModel(model, state) {
  const terms = queryTokens(state.query);
  // A reference also matches verses inside a larger item, e.g. Mt 5,9
  // must find the Beatitudes in Mt 5,3–12.
  const reference = normalize(state.query).trim().match(/^(mt|matej|mk|marko|lk|luka|iv|ivan)\.?\s*(\d{1,2})(?:\s*,\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?$/);
  const bookCodes = { mt:'MT', matej:'MT', mk:'MK', marko:'MK', lk:'LK', luka:'LK', iv:'IV', ivan:'IV' };
  const referenceMatches = ref => ref.book === bookCodes[reference[1]] && ref.chapter === Number(reference[2]) && (!reference[3] || (ref.start <= Number(reference[4] || reference[3]) && ref.end >= Number(reference[3])));
  const matches = item => reference ? (item.references || [item]).some(referenceMatches) : terms.every(term => item.searchIndex.includes(term));
  const orderedGroups = model.readingOrders.get(state.order || model.defaultReadingOrder) || model.groups;
  const merged = orderedGroups.filter(group => (!state.stage || group.stageIds.has(String(state.stage))) && matches(group));
  const individual = model.individuals.filter(item => (!state.book || item.book === state.book) && (!state.book || !state.chapter || item.chapter === Number(state.chapter)) && matches(item));
  return { merged, individual };
}
export function initialState(model, params) {
  const view = params.get('prikaz') === 'zasebno' ? 'individual' : 'merged';
  const book = view === 'individual' && model.books.has(params.get('evandelje')) ? params.get('evandelje') : '';
  const max = book ? model.books.get(book).chapters : 0;
  const chapter = params.get('poglavlje') || '';
  const order = model.readingOrders.has(params.get('redoslijed')) ? params.get('redoslijed') : model.defaultReadingOrder;
  return { view, order, query: (params.get('q') || '').slice(0, 250), book, stage: model.stages.some(stage => String(stage.id) === params.get('odjeljak')) ? params.get('odjeljak') : '', chapter: book && /^\d+$/.test(chapter) && Number(chapter) > 0 && Number(chapter) <= max ? chapter : '' };
}
export function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }

export function resolveId(model, id) {
  const visited = new Set();
  while (model.aliases.has(id) && !visited.has(id)) {
    visited.add(id); id = model.aliases.get(id);
  }
  return id;
}
export function renderReference(ref) {
  const label = ref.label || ref.reference, title = ref.original_title || ref.title || '';
  return `<a class="ref" href="${escapeHtml(ref.url || ref.source_url)}" data-ref-title="${escapeHtml(title)}" data-ref-label="${escapeHtml(label)}" data-ref-book="${escapeHtml(ref.book)}" aria-label="${escapeHtml(label + (title ? ' — ' + title : ''))}" target="_blank" rel="noopener noreferrer"><span class="ref-label">${escapeHtml(label)}</span><span class="external" aria-hidden="true">↗</span></a>`;
}
