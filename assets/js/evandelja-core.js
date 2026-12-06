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
export function makeModel(data) {
  const books = new Map(data.books.map(book => [book.code, book]));
  const originals = data.books.flatMap(book => book.items.map(item => ({ ...item, book: book.code, bookName: book.name, searchIndex: indexText([item.title, item.reference, item.id]) })));
  const originalMap = new Map(originals.map(item => [item.id, item]));
  const originalToMerged = new Map();
  const groups = data.stages.flatMap(stage => stage.groups.map(group => {
    const sources = group.source_ids.map(id => {
      const source = originalMap.get(id);
      if (!source || originalToMerged.has(id)) throw new Error('Invalid source mapping: ' + id);
      originalToMerged.set(id, group.id);
      return source;
    });
    return { ...group, stage: String(stage.id), sources, bookCodes: new Set(group.references.map(ref => ref.book)), searchIndex: indexText([group.title, group.id, ...group.references.map(ref => ref.label), ...sources.flatMap(source => [source.title, source.reference])]) };
  }));
  if (originalToMerged.size !== originals.length) throw new Error('Incomplete source mapping');
  return { books, originals, originalMap, originalToMerged, groups, groupMap: new Map(groups.map(group => [group.id, group])), stages: data.stages };
}
export function filterModel(model, state) {
  const terms = queryTokens(state.query);
  // A reference also matches verses inside a larger item, e.g. Mt 5,9
  // must find the Beatitudes in Mt 5,3–12.
  const reference = normalize(state.query).trim().match(/^(mt|matej|mk|marko|lk|luka|iv|ivan)\.?\s*(\d{1,2})(?:\s*,\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?)?$/);
  const bookCodes = { mt:'MT', matej:'MT', mk:'MK', marko:'MK', lk:'LK', luka:'LK', iv:'IV', ivan:'IV' };
  const referenceMatches = ref => ref.book === bookCodes[reference[1]] && ref.chapter === Number(reference[2]) && (!reference[3] || (ref.start <= Number(reference[4] || reference[3]) && ref.end >= Number(reference[3])));
  const matches = item => reference ? (item.references || [item]).some(referenceMatches) : terms.every(term => item.searchIndex.includes(term));
  const merged = model.groups.filter(group => (!state.book || group.bookCodes.has(state.book)) && (!state.stage || group.stage === state.stage) && matches(group));
  const individual = model.originals.filter(item => (!state.book || item.book === state.book) && (!state.book || !state.chapter || item.chapter === Number(state.chapter)) && matches(item));
  return { merged, individual };
}
export function initialState(model, params) {
  const book = model.books.has(params.get('evandelje')) ? params.get('evandelje') : '';
  const view = params.get('prikaz') === 'zasebno' ? 'individual' : 'merged';
  const max = book ? model.books.get(book).chapters : 0;
  const chapter = params.get('poglavlje') || '';
  return { view, query: (params.get('q') || '').slice(0, 250), book, stage: model.stages.some(stage => String(stage.id) === params.get('odjeljak')) ? params.get('odjeljak') : '', chapter: book && /^\d+$/.test(chapter) && Number(chapter) > 0 && Number(chapter) <= max ? chapter : '' };
}
export function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char])); }
