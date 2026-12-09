import { makeModel, filterModel, initialState, stateParams, toggleCategory, renderMainTitle, gospelNames, resolveId, renderReference, escapeHtml as esc } from './evandelja-core.js?v=20261209-search1';

try {
  const response = await fetch(new URL('../data/evandelja.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  startReader(data);
} catch (error) { document.getElementById('reader-loading').hidden = true; document.getElementById('reader-failure').hidden = false; console.error('Pregled Evanđelja nije dostupan.', error); }

function startReader(data) {
  const model = makeModel(data);
  const state = initialState(model, new URLSearchParams(location.search));
  const reader = document.getElementById('reader');
  const search = document.getElementById('gospel-search');
  const searchForm = document.getElementById('gospel-search-form');
  const searchFeedback = document.getElementById('search-feedback');
  const bookSelect = document.getElementById('gospel-select');
  const bookField = document.getElementById('gospel-field');
  const chapterSelect = document.getElementById('chapter-select');
  const chapterLabel = document.getElementById('chapter-label');
  const individualFilters = document.getElementById('individual-filters');
  const individualToolbar = document.getElementById('individual-toolbar');
  const mainFilters = document.getElementById('main-filters');
  const stageChips = document.getElementById('stage-chips');
  const status = document.getElementById('reading-status');
  const panels = { merged: document.getElementById('panel-merged'), individual: document.getElementById('panel-individual') };
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const mergedNodes = new Map(), individualNodes = new Map();
  let results, searchTimer, headingKey;
  const countLabel = (count, singular, few, many) => `${count} ${count % 10 === 1 && count % 100 !== 11 ? singular : [2,3,4].includes(count % 10) && ![12,13,14].includes(count % 100) ? few : many}`;

  const refHtml = renderReference;
  function mergedCard(group) {
    return `<article class="entry" id="${group.id}" data-entry="${group.id}"><span class="entry-number">${group.number}.</span><div><div class="entry-heading"><h3>${esc(group.title)}</h3></div><div class="entry-refs">${group.references.map(refHtml).join('')}</div></div></article>`;
  }
  function originalCard(item) {
    return `<article class="entry" id="${item.id}" data-entry="${item.id}"><span class="entry-number">${item.number}.</span><div><div class="entry-heading"><h3>${esc(item.title)}</h3></div><div class="entry-refs">${item.references.map(refHtml).join('')}</div></div></article>`;
  }
  function originalChapter(book, chapter) {
    const sections = new Map();
    for (const item of book.items.filter(item => item.chapter === chapter)) {
      if (!sections.has(item.sectionId)) sections.set(item.sectionId, []);
      sections.get(item.sectionId).push(item);
    }
    return `<section class="individual-chapter" data-book-chapter="${chapter}"><h3 class="chapter-heading">${chapter}. poglavlje</h3>${[...sections].map(([id, items]) => `<section class="individual-major" data-source-section="${esc(id)}"><h4 class="individual-major-title">${esc(model.sectionMap.get(id)?.title || '')}</h4>${items.map(originalCard).join('')}</section>`).join('')}</section>`;
  }
  panels.merged.innerHTML = `<section class="reading-stage" data-merged-list><header class="stage-head"><div><span class="stage-no" id="merged-context">SVA POGLAVLJA</span><h2 id="merged-heading">Objedinjeni pregled</h2></div><span class="stage-count">${model.groups.length} cjelina</span></header><div class="main-source-titles" id="merged-main-titles" aria-label="Izvorni glavni naslovi odabranih grupa" hidden></div>${model.groups.map(mergedCard).join('')}</section>`;
  panels.individual.innerHTML = [...model.books.values()].map(book => `<section class="individual-book" data-book="${book.code}"><header class="book-heading"><span class="eyebrow">Zasebni pregled</span><h2>Evanđelje po ${{ MT: 'Mateju', MK: 'Marku', LK: 'Luki', IV: 'Ivanu' }[book.code]}</h2><p>${book.chapters} poglavlja · ${countLabel(book.items.length, 'stavka', 'stavke', 'stavki')} · redoslijed izvornoga teksta</p></header>${Array.from({ length: book.chapters }, (_, index) => originalChapter(book,index+1)).join('')}</section>`).join('');
  panels.merged.querySelectorAll('[data-entry]').forEach(node => mergedNodes.set(node.id, node));
  panels.individual.querySelectorAll('[data-entry]').forEach(node => individualNodes.set(node.id, node));
  stageChips.innerHTML = '<button type="button" class="stage-chip" data-category="" aria-pressed="true">SVE</button>' + model.categories.map(category => `<button type="button" class="stage-chip" data-category="${esc(category.id)}" aria-pressed="false">${esc(category.title)}</button>`).join('');
  const stageButtons = [...stageChips.querySelectorAll('[data-category]')];
  const mainTitles = document.getElementById('merged-main-titles');

  function chapterOptions() {
    bookField.hidden = state.view !== 'individual';
    individualFilters.hidden = state.view !== 'individual';
    individualToolbar.hidden = state.view !== 'individual';
    mainFilters.hidden = state.view !== 'merged';
    bookSelect.value = state.book;
    chapterLabel.textContent = 'Poglavlje Evanđelja';
    const book = model.books.get(state.book); chapterSelect.disabled = !book;
    chapterSelect.innerHTML = book ? '<option value="">Sva poglavlja</option>' + Array.from({ length: book.chapters }, (_, i) => `<option value="${i + 1}">${i + 1}. poglavlje</option>`).join('') : '<option value="">Najprije odaberi Evanđelje</option>';
    chapterSelect.value = book ? state.chapter : '';
  }
  function updateUrl(clearHash = false) {
    const query = stateParams(state).toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + (clearHash ? '' : location.hash));
  }
  function renderFilters(writeUrl = true) {
    hideSearchFeedback();
    hideReferenceTooltip();
    hideHeadingTooltip();
    results = filterModel(model, state);
    const mergedSet = new Set(results.merged.map(group => group.id)); const originalSet = new Set(results.individual.map(item => item.id));
    for (const [id, node] of mergedNodes) node.hidden = !mergedSet.has(id);
    for (const [id, node] of individualNodes) node.hidden = !originalSet.has(id);
    stageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category ? state.categories.includes(button.dataset.category) : !state.categories.length)));
    const selected = state.categories.map(id => model.categoryMap.get(id));
    document.getElementById('merged-heading').textContent = selected.length === 1 ? selected[0].title : 'Objedinjeni pregled';
    document.getElementById('merged-context').textContent = selected.length ? 'ODABRANE GRUPE GLAVNIH NASLOVA' : 'SVA POGLAVLJA';
    const nextHeadingKey = state.categories.join(',');
    if (headingKey !== nextHeadingKey) {
      headingKey = nextHeadingKey;
      const ids = [...new Set(selected.flatMap(category => category.stage_ids))];
      mainTitles.innerHTML = ids.map(id => renderMainTitle(model.stageMap.get(id))).join('<span class="main-title-separator" aria-hidden="true"> | </span>');
    }
    mainTitles.hidden = !selected.length;
    panels.merged.querySelector('.stage-count').textContent = countLabel(results.merged.length, 'cjelina', 'cjeline', 'cjelina');
    panels.individual.querySelectorAll('[data-source-section], [data-book-chapter]').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.individual.querySelectorAll('.individual-book').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.merged.hidden = state.view !== 'merged'; panels.individual.hidden = state.view !== 'individual';
    tabs.forEach(tab => { const selected = tab.dataset.view === state.view; tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1; });
    document.getElementById('merged-count').textContent = results.merged.length;
    document.getElementById('individual-count').textContent = results.individual.length;
    const count = results[state.view].length; const total = state.view === 'merged' ? model.groups.length : model.individuals.length;
    status.innerHTML = `Prikazano <strong>${count}</strong> od ${total} ${state.view === 'merged' ? 'cjelina' : 'stavki'}${state.view === 'individual' && state.book ? ' · ' + esc(model.books.get(state.book).name) : ''}`;
    document.getElementById('no-results').hidden = count !== 0;
    document.getElementById('print-title').textContent = state.view === 'merged' ? 'Evanđelja — objedinjeni pregled' : 'Evanđelja — zasebni pregledi';
    if (writeUrl) updateUrl();
  }
  function hideSearchFeedback() {
    searchFeedback.hidden = true;
    searchFeedback.textContent = '';
  }
  function submitSearch(event) {
    event.preventDefault();
    clearTimeout(searchTimer);
    state.query = search.value;
    renderFilters(false); // Flush pending typing before choosing the first result.
    updateUrl(true); // A previous entry anchor must not override this search on reload.
    const first = state.query.trim() ? results[state.view][0] : undefined;
    if (!first) {
      searchFeedback.textContent = state.query.trim() ? 'Nema rezultata. Pokušaj drugi pojam ili promijeni filtre.' : 'Upiši pojam za pretragu.';
      searchFeedback.hidden = false;
      search.focus({ preventScroll:true });
      return;
    }
    // Also dismiss the mobile keyboard after its Search action succeeds.
    search.blur();
    const heading = document.getElementById(first.id).querySelector('.entry-heading h3');
    requestAnimationFrame(() => heading.scrollIntoView({ behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block:'start' }));
  }
  function setView(view) { state.view = view; chapterOptions(); renderFilters(); }
  function reset() { clearTimeout(searchTimer); state.query = ''; state.book = ''; state.categories = []; state.chapter = ''; search.value = ''; bookSelect.value = ''; chapterOptions(); renderFilters(); }
  function goTo(id, scroll = true) {
    id = resolveId(model, id);
    const group = model.groupMap.get(id), original = model.originalMap.get(id) || model.individualMap.get(id);
    if (!group && !original) return;
    clearTimeout(searchTimer); state.query = ''; state.categories = []; state.chapter = ''; search.value = '';
    if (original) { state.view = 'individual'; state.book = original.book; }
    else state.view = 'merged';
    bookSelect.value = state.book; chapterOptions(); renderFilters(false);
    history.replaceState(null, '', location.pathname + '#' + id); updateUrl();
    const node = document.getElementById(model.sourceToIndividual.get(id) || id);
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
  searchForm.addEventListener('submit', submitSearch);
  search.addEventListener('input', () => { hideSearchFeedback(); clearTimeout(searchTimer); state.query = search.value; searchTimer = setTimeout(() => renderFilters(), 100); });
  search.addEventListener('keydown', event => { if (event.key === 'Escape') hideSearchFeedback(); });
  document.addEventListener('pointerdown', event => { if (!search.closest('.search-control').contains(event.target)) hideSearchFeedback(); });
  bookSelect.addEventListener('change', () => { clearTimeout(searchTimer); state.book = bookSelect.value; state.chapter = ''; chapterOptions(); renderFilters(); });
  chapterSelect.addEventListener('change', () => { state.chapter = chapterSelect.value; renderFilters(); });
  stageChips.addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button || !stageChips.contains(button)) return;
    state.categories = toggleCategory(model, state.categories, button.dataset.category);
    renderFilters();
  });
  document.getElementById('reset-filters').addEventListener('click', reset);
  document.querySelector('[data-reset-reader]').addEventListener('click', reset);
  document.getElementById('print-reader').addEventListener('click', () => window.print());
  function hashTarget() { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }
  window.addEventListener('hashchange', () => goTo(hashTarget()));
  const sourceNotes = document.getElementById('source-notes-content');
  const ksSourceUrl = 'https://biblija.ks.hr/';
  const ksSourceLink = '<a class="source-link" href="https://biblija.ks.hr/" target="_blank" rel="noopener noreferrer">Kršćanska sadašnjost</a>';
  sourceNotes.innerHTML = data.sourceNotes.map(note => `<p>${esc(note).replace(ksSourceUrl, ksSourceLink)}</p>`).join('') + `<p><strong>Obuhvat pregleda:</strong> ${model.groups.length} objedinjenih cjelina i ${model.individuals.length} stavki po Evanđeljima, kroz ${[...model.books.values()].reduce((sum, book) => sum + book.chapters, 0)} poglavlja.</p><p>Svaka referenca u objedinjenom pregledu ima pripadajuću stavku s izvornim naslovom i istom referencom u pregledu odgovarajućeg Evanđelja.</p>`;
  document.querySelectorAll('[data-merged-total]').forEach(node => { node.textContent = model.groups.length; });
  document.querySelectorAll('[data-main-filter-total]').forEach(node => { node.textContent = model.stages.length; });
  document.querySelectorAll('[data-individual-total]').forEach(node => { node.textContent = model.individuals.length; });
  const hideReferenceTooltip = setupReferenceTooltips(reader);
  const hideHeadingTooltip = setupHeadingTooltips(reader, hideReferenceTooltip);
  search.value = state.query; bookSelect.value = state.book; chapterOptions(); renderFilters();
  reader.hidden = false; document.getElementById('reader-loading').hidden = true;
  if (location.hash) goTo(hashTarget());
}

function setupReferenceTooltips(reader) {
  const tooltip = document.createElement('div');
  tooltip.id = 'reference-tooltip';
  tooltip.className = 'reference-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  const book = document.createElement('span');
  book.className = 'reference-tooltip-book';
  const title = document.createElement('strong');
  const label = document.createElement('span');
  label.className = 'reference-tooltip-label';
  tooltip.append(book, title, label);
  document.body.append(tooltip);
  let active, hideTimer, dismissed;

  function hide() {
    clearTimeout(hideTimer);
    tooltip.hidden = true;
    if (active) {
      const ids = (active.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== tooltip.id);
      if (ids.length) active.setAttribute('aria-describedby', ids.join(' '));
      else active.removeAttribute('aria-describedby');
    }
    active = undefined;
  }
  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 140);
  }
  function positionTooltip() {
    if (!active || tooltip.hidden) return;
    const viewportWidth = document.documentElement.clientWidth || innerWidth;
    const viewportHeight = document.documentElement.clientHeight || innerHeight;
    const maxWidth = matchMedia('(max-width: 760px)').matches ? 300 : 330;
    tooltip.style.maxWidth = `${Math.max(1, Math.min(maxWidth, viewportWidth - 24))}px`;
    const bounds = active.getBoundingClientRect();
    const height = tooltip.offsetHeight, width = tooltip.offsetWidth;
    const left = Math.max(12, Math.min(viewportWidth - width - 12, bounds.left + bounds.width / 2 - width / 2));
    const above = bounds.top >= height + 18;
    const top = above ? bounds.top - height - 10 : bounds.bottom + 10;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, Math.min(viewportHeight - height - 8, top))}px`;
    tooltip.dataset.placement = above ? 'above' : 'below';
  }
  function show(ref) {
    if (!ref || !reader.contains(ref) || dismissed === ref) return;
    clearTimeout(hideTimer);
    if (active !== ref) hide();
    active = ref;
    book.textContent = { MT: 'Evanđelje po Mateju', MK: 'Evanđelje po Marku', LK: 'Evanđelje po Luki', IV: 'Evanđelje po Ivanu' }[ref.dataset.refBook] || '';
    title.textContent = ref.dataset.refTitle;
    label.textContent = ref.dataset.refLabel;
    tooltip.hidden = false;
    positionTooltip();
    const ids = new Set((ref.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    ids.add(tooltip.id);
    ref.setAttribute('aria-describedby', [...ids].join(' '));
  }
  reader.addEventListener('pointerover', event => {
    if (event.pointerType !== 'touch') show(event.target.closest('.ref'));
  });
  reader.addEventListener('pointerout', event => {
    const ref = event.target.closest('.ref');
    if (!ref || ref.contains(event.relatedTarget)) return;
    if (dismissed === ref) dismissed = undefined;
    if (!tooltip.contains(event.relatedTarget) && document.activeElement !== ref) scheduleHide();
  });
  reader.addEventListener('focusin', event => show(event.target.closest('.ref')));
  reader.addEventListener('focusout', event => {
    dismissed = undefined;
    if (event.target.closest('.ref')) scheduleHide();
  });
  tooltip.addEventListener('pointerenter', () => clearTimeout(hideTimer));
  tooltip.addEventListener('pointerleave', () => {
    if (document.activeElement !== active) scheduleHide();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) { dismissed = active; hide(); }
  });
  window.addEventListener('scroll', () => {
    if (active && document.activeElement === active) positionTooltip();
    else hide();
  }, { passive: true, capture: true });
  window.addEventListener('resize', positionTooltip, { passive: true });
  window.addEventListener('blur', hide);
  return hide;
}

function setupHeadingTooltips(reader, hideReferenceTooltip) {
  const tooltip = document.createElement('div');
  tooltip.id = 'heading-tooltip';
  tooltip.className = 'reference-tooltip heading-tooltip';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;
  const label = document.createElement('span');
  label.className = 'reference-tooltip-book';
  label.textContent = 'Izvor glavnog naslova';
  const names = document.createElement('strong');
  tooltip.append(label, names);
  document.body.append(tooltip);
  let active, hideTimer, dismissed;
  function hide() {
    clearTimeout(hideTimer);
    tooltip.hidden = true;
    if (active) {
      const ids = (active.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== tooltip.id);
      if (ids.length) active.setAttribute('aria-describedby', ids.join(' '));
      else active.removeAttribute('aria-describedby');
    }
    active = undefined;
  }
  function scheduleHide() { clearTimeout(hideTimer); hideTimer = setTimeout(hide,140); }
  function position() {
    if (!active || tooltip.hidden) return;
    const width = document.documentElement.clientWidth || innerWidth;
    const height = document.documentElement.clientHeight || innerHeight;
    tooltip.style.maxWidth = `${Math.max(1,Math.min(330,width-24))}px`;
    const bounds = active.getBoundingClientRect();
    const left = bounds.left + bounds.width/2 - tooltip.offsetWidth/2;
    const top = bounds.top >= tooltip.offsetHeight+18 ? bounds.top-tooltip.offsetHeight-10 : bounds.bottom+10;
    tooltip.style.left = `${Math.max(12,Math.min(width-tooltip.offsetWidth-12,left))}px`;
    tooltip.style.top = `${Math.max(8,Math.min(height-tooltip.offsetHeight-8,top))}px`;
  }
  function show(heading) {
    if (!heading || !reader.contains(heading) || heading === dismissed) return;
    clearTimeout(hideTimer);
    if (active !== heading) hide();
    hideReferenceTooltip();
    active = heading;
    names.textContent = gospelNames(heading.dataset.headingBooks.split(',')).join('\n');
    tooltip.hidden = false;
    position();
    const ids = new Set((heading.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
    ids.add(tooltip.id);
    heading.setAttribute('aria-describedby',[...ids].join(' '));
  }
  reader.addEventListener('pointerover',event => {
    if (event.target.closest('.ref')) hide();
    if (event.pointerType !== 'touch') show(event.target.closest('[data-heading-books]'));
  });
  reader.addEventListener('pointerout',event => {
    const heading = event.target.closest('[data-heading-books]');
    if (!heading || heading.contains(event.relatedTarget)) return;
    if (dismissed === heading) dismissed = undefined;
    if (!tooltip.contains(event.relatedTarget) && document.activeElement !== heading) scheduleHide();
  });
  reader.addEventListener('focusin',event => {
    if (event.target.closest('.ref')) hide();
    show(event.target.closest('[data-heading-books]'));
  });
  reader.addEventListener('focusout',event => { dismissed = undefined; if (event.target.closest('[data-heading-books]')) scheduleHide(); });
  reader.addEventListener('click',event => show(event.target.closest('[data-heading-books]')));
  tooltip.addEventListener('pointerenter',() => clearTimeout(hideTimer));
  tooltip.addEventListener('pointerleave',() => { if (document.activeElement !== active) scheduleHide(); });
  document.addEventListener('pointerdown',event => { if (!event.target.closest('[data-heading-books]') && !tooltip.contains(event.target)) hide(); });
  document.addEventListener('keydown',event => { if (event.key === 'Escape' && active) { dismissed = active; hide(); } });
  window.addEventListener('scroll',() => { if (active && document.activeElement === active) position(); else hide(); },{ passive:true, capture:true });
  window.addEventListener('resize',position,{ passive:true });
  window.addEventListener('blur',hide);
  return hide;
}
