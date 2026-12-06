import data from './evandelja-data.js';
import { makeModel, filterModel, initialState, escapeHtml as esc } from './evandelja-core.js';

const labels = { okvir: 'Književni okvir', paralela: 'Paralelni izvještaji', razlika: 'Razlike u izvještajima', raspored: 'Različit smještaj', sporno: 'Otvoreno pitanje', pouka: 'Usporedba pouka', sazetak: 'Sažetak djelovanja', ponavljanje: 'Druga prigoda pouke', jedan_izvor: 'Jedan izvor' };
try { startReader(); } catch (error) { document.getElementById('reader-loading').hidden = true; document.getElementById('reader-failure').hidden = false; console.error('Pregled Evanđelja nije dostupan.', error); }

function startReader() {
  const model = makeModel(data);
  const state = initialState(model, new URLSearchParams(location.search));
  const reader = document.getElementById('reader');
  const search = document.getElementById('gospel-search');
  const bookSelect = document.getElementById('gospel-select');
  const chapterSelect = document.getElementById('chapter-select');
  const chapterLabel = document.getElementById('chapter-label');
  const status = document.getElementById('reading-status');
  const panels = { merged: document.getElementById('panel-merged'), individual: document.getElementById('panel-individual') };
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const detailButton = document.getElementById('toggle-details');
  const mergedNodes = new Map(), individualNodes = new Map();
  let results, searchTimer;
  const countLabel = (count, singular, few, many) => `${count} ${count % 10 === 1 && count % 100 !== 11 ? singular : [2,3,4].includes(count % 10) && ![12,13,14].includes(count % 100) ? few : many}`;

  const refHtml = ref => `<a class="ref" href="${esc(ref.url || ref.source_url)}" target="_blank" rel="noopener noreferrer">${esc(ref.label || ref.reference)}<span class="external" aria-hidden="true">↗</span></a>`;
  function mergedCard(group) {
    const bookCount = group.bookCodes.size;
    const summary = bookCount > 1 ? `Usporedi izvještaje · ${bookCount} Evanđelja` : 'Pojedinosti i izvor';
    const badge = !['jedan_izvor', 'paralela'].includes(group.type) ? `<span class="badge ${['okvir', 'ponavljanje', 'sazetak'].includes(group.type) ? 'badge-neutral' : ''}">${esc(labels[group.type])}</span>` : '';
    return `<article class="entry" id="${group.id}" data-entry="${group.id}"><span class="entry-number">${group.number}.</span><div><div class="entry-heading"><h3>${esc(group.title)}</h3><a class="permalink" href="#${group.id}" aria-label="Poveznica na cjelinu ${group.number}">#</a></div><div class="entry-refs">${group.references.map(refHtml).join('')}${badge}</div><details class="entry-details" data-merged-details="${group.id}"><summary>${summary}</summary><div class="lazy-details"></div></details></div></article>`;
  }
  function originalCard(item) {
    return `<article class="entry" id="${item.id}" data-entry="${item.id}"><span class="entry-number">${item.number}.</span><div><div class="entry-heading"><h3>${esc(item.title)}</h3><a class="permalink" href="#${item.id}" aria-label="Poveznica na stavku ${item.number}, ${esc(item.bookName)}">#</a></div><div class="entry-refs">${refHtml(item)}</div><details class="entry-details" data-original-details="${item.id}"><summary>Veza s objedinjenim pregledom</summary><div class="lazy-details"></div></details></div></article>`;
  }
  panels.merged.innerHTML = data.stages.map(stage => `<section class="reading-stage" data-stage="${stage.id}" id="odjeljak-${stage.id}"><header class="stage-head"><div><span class="stage-no">POGLAVLJE PREGLEDA ${String(stage.id).padStart(2, '0')}</span><h2>${esc(stage.title)}</h2></div><span class="stage-count">${stage.groups.length} cjelina</span></header><details class="stage-context"><summary>O ovom poglavlju</summary><p>${esc(stage.note.text)}</p>${stage.note.links.length ? `<ul class="stage-related">${stage.note.links.map(link => `<li><button type="button" class="inline-related" data-go="${esc(link.target)}">${esc(link.text)}</button></li>`).join('')}</ul>` : ''}</details>${stage.groups.map(group => mergedCard(model.groupMap.get(group.id))).join('')}</section>`).join('');
  panels.individual.innerHTML = data.books.map(book => `<section class="individual-book" data-book="${book.code}"><header class="book-heading"><span class="eyebrow">Zasebni pregled</span><h2>Evanđelje po ${{ MT: 'Mateju', MK: 'Marku', LK: 'Luki', IV: 'Ivanu' }[book.code]}</h2><p>${book.chapters} poglavlja · ${book.items.length} stavki · redoslijed izvornoga teksta</p></header>${Array.from({ length: book.chapters }, (_, index) => { const chapter = index + 1; return `<section class="individual-chapter" data-book-chapter="${chapter}"><h3 class="chapter-heading">${chapter}. poglavlje</h3>${book.items.filter(item => item.chapter === chapter).map(item => originalCard(model.originalMap.get(item.id))).join('')}</section>`; }).join('')}</section>`).join('');
  panels.merged.querySelectorAll('[data-entry]').forEach(node => mergedNodes.set(node.id, node));
  panels.individual.querySelectorAll('[data-entry]').forEach(node => individualNodes.set(node.id, node));

  function fillMergedDetails(details) {
    if (details.dataset.filled) return;
    const group = model.groupMap.get(details.dataset.mergedDetails);
    let html = group.note ? `<p>${esc(group.note)}</p>` : '';
    for (const book of data.books) {
      const sources = group.sources.filter(source => source.book === book.code);
      if (!sources.length) continue;
      html += `<section class="source-group"><h4>${esc(book.name)}</h4><ul>${sources.map(source => `<li><a href="${esc(source.source_url)}" target="_blank" rel="noopener noreferrer">${esc(source.reference)}</a> — ${esc(source.title)} <button type="button" class="inline-related" data-go="${source.id}" aria-label="Prikaži ${esc(source.reference)} u zasebnom pregledu">Zasebni pregled ↗</button></li>`).join('')}</ul></section>`;
    }
    if (group.reference_scope_note) html += `<p>${esc(group.reference_scope_note)}</p>`;
    if (group.supplemental_references?.length) html += `<p>Dopunske poveznice na pripadajuće retke širih izvještaja: ${group.supplemental_references.map(ref => refHtml(ref)).join(' ')}. Dio su istih događaja, a nisu dodatno numerirane izvorne stavke.</p>`;
    details.querySelector('.lazy-details').innerHTML = html;
    details.dataset.filled = 'true';
  }
  function fillOriginalDetails(details) {
    if (details.dataset.filled) return;
    const item = model.originalMap.get(details.dataset.originalDetails);
    const group = model.groupMap.get(model.originalToMerged.get(item.id));
    details.querySelector('.lazy-details').innerHTML = `<p>Ova je stavka povezana s objedinjenom cjelinom <strong>${group.number}. ${esc(group.title)}</strong>.</p>${group.note ? `<p>${esc(group.note)}</p>` : ''}<button type="button" class="inline-related" data-go="${group.id}">Prikaži povezanu cjelinu u objedinjenom pregledu →</button>`;
    details.dataset.filled = 'true';
  }
  reader.querySelectorAll('.entry-details').forEach(details => details.addEventListener('toggle', () => { if (details.open) { if (details.dataset.mergedDetails) fillMergedDetails(details); else fillOriginalDetails(details); } updateDetailButton(); }));

  function chapterOptions() {
    if (state.view === 'merged') {
      chapterLabel.textContent = 'Poglavlje pregleda'; chapterSelect.disabled = false;
      chapterSelect.innerHTML = '<option value="">Sva poglavlja pregleda</option>' + data.stages.map(stage => `<option value="${stage.id}">${stage.id}. ${esc(stage.title)}</option>`).join('');
      chapterSelect.value = state.stage;
    } else {
      chapterLabel.textContent = 'Poglavlje Evanđelja';
      const book = model.books.get(state.book); chapterSelect.disabled = !book;
      chapterSelect.innerHTML = book ? '<option value="">Sva poglavlja</option>' + Array.from({ length: book.chapters }, (_, i) => `<option value="${i + 1}">${i + 1}. poglavlje</option>`).join('') : '<option value="">Najprije odaberi Evanđelje</option>';
      chapterSelect.value = book ? state.chapter : '';
    }
  }
  function updateUrl() {
    const params = new URLSearchParams();
    if (state.view === 'individual') params.set('prikaz', 'zasebno');
    if (state.book) params.set('evandelje', state.book);
    if (state.query.trim()) params.set('q', state.query.trim());
    if (state.stage) params.set('odjeljak', state.stage);
    if (state.chapter && state.book) params.set('poglavlje', state.chapter);
    const query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + location.hash);
  }
  function visibleDetails() { return [...panels[state.view].querySelectorAll('.entry:not([hidden]) .entry-details')]; }
  function updateDetailButton() { const visible = visibleDetails(); detailButton.textContent = visible.length && visible.every(details => details.open) ? 'Zatvori pojedinosti' : 'Otvori pojedinosti'; detailButton.disabled = !visible.length; }
  function renderFilters(writeUrl = true) {
    results = filterModel(model, state);
    const mergedSet = new Set(results.merged.map(group => group.id)); const originalSet = new Set(results.individual.map(item => item.id));
    for (const [id, node] of mergedNodes) node.hidden = !mergedSet.has(id);
    for (const [id, node] of individualNodes) node.hidden = !originalSet.has(id);
    panels.merged.querySelectorAll('[data-stage]').forEach(section => {
      const count = section.querySelectorAll('.entry:not([hidden])').length;
      section.hidden = !count;
      section.querySelector('.stage-count').textContent = countLabel(count, 'cjelina', 'cjeline', 'cjelina');
    });
    panels.individual.querySelectorAll('[data-book-chapter]').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.individual.querySelectorAll('.individual-book').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.merged.hidden = state.view !== 'merged'; panels.individual.hidden = state.view !== 'individual';
    tabs.forEach(tab => { const selected = tab.dataset.view === state.view; tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; });
    document.getElementById('merged-count').textContent = results.merged.length;
    document.getElementById('individual-count').textContent = results.individual.length;
    const count = results[state.view].length; const total = state.view === 'merged' ? 515 : 871;
    status.innerHTML = `Prikazano <strong>${count}</strong> od ${total} ${state.view === 'merged' ? 'cjelina' : 'stavki'}${state.book ? ' · ' + esc(model.books.get(state.book).name) : ''}`;
    document.getElementById('no-results').hidden = count !== 0;
    document.getElementById('print-title').textContent = state.view === 'merged' ? 'Evanđelja — objedinjeni pregled' : 'Evanđelja — zasebni pregledi';
    updateDetailButton(); if (writeUrl) updateUrl();
  }
  function setView(view) { state.view = view; chapterOptions(); renderFilters(); }
  function reset() { state.query = ''; state.book = ''; state.stage = ''; state.chapter = ''; search.value = ''; bookSelect.value = ''; chapterOptions(); renderFilters(); }
  function goTo(id, scroll = true) {
    const group = model.groupMap.get(id), original = model.originalMap.get(id);
    if (!group && !original) return;
    state.query = ''; state.stage = ''; state.chapter = ''; search.value = '';
    if (original) { state.view = 'individual'; state.book = original.book; }
    else { state.view = 'merged'; if (state.book && !group.bookCodes.has(state.book)) state.book = ''; }
    bookSelect.value = state.book; chapterOptions(); renderFilters(false);
    history.replaceState(null, '', location.pathname + '#' + id); updateUrl();
    const node = document.getElementById(id);
    const details = node.querySelector('.entry-details'); details.open = true;
    if (scroll) requestAnimationFrame(() => { node.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => setView(tab.dataset.view));
    tab.addEventListener('keydown', event => {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']; if (!keys.includes(event.key)) return;
      event.preventDefault(); const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      tabs[target].focus(); setView(tabs[target].dataset.view);
    });
  });
  search.addEventListener('input', () => { clearTimeout(searchTimer); state.query = search.value; searchTimer = setTimeout(() => renderFilters(), 100); });
  bookSelect.addEventListener('change', () => { clearTimeout(searchTimer); state.book = bookSelect.value; state.chapter = ''; chapterOptions(); renderFilters(); });
  chapterSelect.addEventListener('change', () => { if (state.view === 'merged') state.stage = chapterSelect.value; else state.chapter = chapterSelect.value; renderFilters(); });
  document.getElementById('reset-filters').addEventListener('click', reset);
  document.querySelector('[data-reset-reader]').addEventListener('click', reset);
  detailButton.addEventListener('click', () => { const visible = visibleDetails(); const open = visible.some(details => !details.open); visible.forEach(details => { if (open) { if (details.dataset.mergedDetails) fillMergedDetails(details); else fillOriginalDetails(details); } details.open = open; }); updateDetailButton(); });
  document.getElementById('print-reader').addEventListener('click', () => window.print());
  reader.addEventListener('click', event => { const button = event.target.closest('[data-go]'); if (button) goTo(button.dataset.go); });
  function hashTarget() { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }
  window.addEventListener('hashchange', () => goTo(hashTarget()));
  const sourceNotes = document.getElementById('source-notes-content');
  sourceNotes.innerHTML = data.sourceNotes.map(note => `<p>${esc(note)}</p>`).join('') + `<p><strong>Provjera obuhvata:</strong> svih 871 izvornih stavki uključeno je točno jednom u 515 cjelina. Obuhvaćeno je 89 poglavlja i 3.771 zatečena oznaka retka; nijedna nije ostala nepokrivena. To je provjera raspona, a ne dokaz sigurnosti svakog kronološkog povezivanja.</p><ul>${data.methodologicalLinks.map(link => `<li><a href="${esc(link.url)}" target="_blank" rel="noopener noreferrer">${esc(link.name)}</a></li>`).join('')}</ul>`;
  search.value = state.query; bookSelect.value = state.book; chapterOptions(); renderFilters(false);
  reader.hidden = false; document.getElementById('reader-loading').hidden = true;
  if (location.hash) goTo(hashTarget());
}
