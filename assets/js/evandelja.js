import { makeModel, filterModel, initialState, stateParams, toggleCategory, resolveId, renderReference, evandeljePassageTitles, escapeHtml as esc } from './evandelja-core.js?v=1.11.4-evandelje';
import { renderEvandeljePrint } from './evandelja-print.js?v=1.11.4-evandelje';

const evandeljePriority = ['MT', 'MK', 'LK', 'IV'];
const bookNames = { MT: 'Evanđelje po Mateju', MK: 'Evanđelje po Marku', LK: 'Evanđelje po Luki', IV: 'Evanđelje po Ivanu' };
const titleArrow = '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 10H5m0-4h14m-5 8H5m0 4h6"/><path class="title-arrow" d="M18 14v6m-3-3 3 3 3-3"/></svg>';

function evandeljeBookBadge(code) {
  const badge = document.createElement('span');
  badge.className = 'ref evandelje-book-chip';
  badge.dataset.evandelje = code;
  badge.textContent = bookNames[code];
  return badge;
}

try {
  const response = await fetch(new URL('../data/evandelja.json', import.meta.url), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.json();
  startReader(data);
} catch (error) { document.getElementById('reader-loading').hidden = true; document.getElementById('reader-failure').hidden = false; console.error('Pregled Evanđelja nije dostupan.', error); }


function startReader(data) {
  const model = makeModel(data);
  const state = initialState(model, new URLSearchParams(location.search));
  state.view = state.book ? 'individual' : 'merged';
  const reader = document.getElementById('reader');
  const search = document.getElementById('evandelje-search');
  const searchForm = document.getElementById('evandelje-search-form');
  const searchFeedback = document.getElementById('search-feedback');
  const evandeljeButtons = [...document.querySelectorAll('input[name="evandelje"]')];
  const chapterSelect = document.getElementById('chapter-select');
  const chapterLabel = document.getElementById('chapter-label');
  const individualFilters = document.getElementById('individual-filters');
  const individualToolbar = document.getElementById('individual-toolbar');
  const mainFilters = document.getElementById('main-filters');
  const mainFiltersLabel = document.getElementById('main-filters-label');
  const stageChips = document.getElementById('stage-chips');
  const status = document.getElementById('reading-status');
  const printButton = document.getElementById('print-reader');
  const panels = { merged: document.getElementById('panel-merged'), individual: document.getElementById('panel-individual') };
  const mergedNodes = new Map(), individualNodes = new Map(), relatedTitles = new Map();
  let results, searchTimer;
  const countLabel = (count, singular, few, many) => `${count} ${count % 10 === 1 && count % 100 !== 11 ? singular : [2,3,4].includes(count % 10) && ![12,13,14].includes(count % 100) ? few : many}`;

  function refHtml(ref) {
    const sections = (ref.source_ids || []).flatMap(id => {
      const section = model.sectionMap.get(model.originalMap.get(id)?.ks_section_id);
      return section?.book === ref.book ? [section.title] : [];
    });
    return renderReference(ref, { sectionTitles: [...new Set(sections)] });
  }
  function mergedCard(group) {
    const [primary, ...alternatives] = evandeljePassageTitles(group.references);
    const accent = evandeljePriority.find(book => primary.books.has(book));
    let more = '';
    if (alternatives.length) {
      relatedTitles.set(group.id, alternatives);
      more = `&#8288;<button type="button" class="more-titles" data-related="${esc(group.id)}" aria-label="Ostali naslovi: ${esc(primary.title)}" aria-controls="related-title-popup" aria-expanded="false">${titleArrow}</button>`;
    }
    const heading = `<span class="evandelje-title" data-evandelje="${accent}">${esc(primary.title)}</span>${more}`;
    const references = group.references.filter(ref => !ref.chip_continuation)
      .map(ref => refHtml(ref.chip_label ? { ...ref, label: ref.chip_label } : ref)).join('');
    return `<article class="entry" id="${group.id}" data-entry="${group.id}"><span class="entry-number">${group.number}.</span><div><div class="entry-heading"><h3>${heading}</h3></div><div class="entry-refs">${references}</div></div></article>`;
  }
  function originalCard(item) {
    return `<article class="entry" id="${item.id}" data-entry="${item.id}"><span class="entry-number">${item.number}.</span><div><div class="entry-heading"><h3><span class="evandelje-title" data-evandelje="${item.book}">${esc(item.title)}</span></h3></div><div class="entry-refs">${item.references.map(refHtml).join('')}</div></div></article>`;
  }
  function originalChapter(book, chapter) {
    const sections = new Map();
    for (const item of book.items.filter(item => item.chapter === chapter)) {
      if (!sections.has(item.sectionId)) sections.set(item.sectionId, []);
      sections.get(item.sectionId).push(item);
    }
    return `<section class="individual-chapter" data-book-chapter="${chapter}"><h3 class="chapter-heading">${chapter}. poglavlje</h3>${[...sections].map(([id, items]) => `<section class="individual-major" data-source-section="${esc(id)}"><h4 class="individual-major-title">${esc(model.sectionMap.get(id)?.title || '')}</h4>${items.map(originalCard).join('')}</section>`).join('')}</section>`;
  }
  panels.merged.innerHTML = `<section class="reading-stage" data-merged-list>${model.groups.map(mergedCard).join('')}</section>`;
  panels.individual.innerHTML = [...model.books.values()].map(book => `<section class="individual-book" data-book="${book.code}"><header class="book-heading"><h2>Evanđelje po ${{ MT: 'Mateju', MK: 'Marku', LK: 'Luki', IV: 'Ivanu' }[book.code]}</h2><p>${book.chapters} poglavlja · ${countLabel(book.items.length, 'stavka', 'stavke', 'stavki')} · redoslijed izvornoga teksta</p></header>${Array.from({ length: book.chapters }, (_, index) => originalChapter(book,index+1)).join('')}</section>`).join('');
  panels.merged.querySelectorAll('[data-entry]').forEach(node => mergedNodes.set(node.id, node));
  panels.individual.querySelectorAll('[data-entry]').forEach(node => individualNodes.set(node.id, node));
  stageChips.innerHTML = '<button type="button" class="stage-chip" data-category="" aria-pressed="true">SVE</button>' + model.categories.map(category => `<button type="button" class="stage-chip" data-category="${esc(category.id)}" aria-pressed="false">${esc(category.title)}</button>`).join('');
  const stageButtons = [...stageChips.querySelectorAll('[data-category]')];
  const mainTitles = document.getElementById('merged-main-titles');

  function chapterOptions() {
    individualFilters.hidden = state.view !== 'individual';
    individualToolbar.hidden = state.view !== 'individual';
    mainFilters.hidden = state.view !== 'merged';
    evandeljeButtons.forEach(button => { button.checked = button.value === state.book; });
    chapterLabel.textContent = 'Poglavlje Evanđelja';
    const book = model.books.get(state.book); chapterSelect.disabled = !book;
    chapterSelect.innerHTML = book ? '<option value="">Sva poglavlja</option>' + Array.from({ length: book.chapters }, (_, i) => `<option value="${i + 1}">${i + 1}. poglavlje</option>`).join('') : '<option value="">Najprije odaberi Evanđelje</option>';
    chapterSelect.value = book ? state.chapter : '';
  }
  function updateUrl(clearHash = false) {
    const params = stateParams(state);
    params.delete('prikaz');
    const query = params.toString();
    history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + (clearHash ? '' : location.hash));
  }
  function renderFilters(writeUrl = true) {
    hideSearchFeedback();
    hideReferenceTooltip();
    hideRelatedTitles();
    results = filterModel(model, state);
    const mergedSet = new Set(results.merged.map(group => group.id)); const originalSet = new Set(results.individual.map(item => item.id));
    for (const [id, node] of mergedNodes) node.hidden = !mergedSet.has(id);
    for (const [id, node] of individualNodes) node.hidden = !originalSet.has(id);
    stageButtons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.category ? state.categories.includes(button.dataset.category) : !state.categories.length)));
    const selected = state.categories.map(id => model.categoryMap.get(id));
    switch (selected.length) {
      case 0:
        mainFiltersLabel.textContent = 'Odabrane SVE biblijske cjeline';
        break;
      case 1:
        mainFiltersLabel.textContent = `Odabrana biblijska cjelina: ${selected[0].title}`;
        break;
      default:
        mainFiltersLabel.textContent = selected.length <= 4
          ? `Odabrane ${selected.length} biblijske cjeline`
          : `Odabrano ${selected.length} biblijskih cjelina`;
    }
    const context = document.getElementById('merged-context');
    context.textContent = selected.length ? 'ODABRANE BIBLIJSKE CJELINE' : 'SVE BIBLIJSKE CJELINE';
    context.hidden = Boolean(state.book);
    mainTitles.textContent = selected.map(category => category.title).join(' · ');
    mainTitles.hidden = Boolean(state.book) || !selected.length;
    panels.individual.querySelectorAll('[data-source-section], [data-book-chapter]').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.individual.querySelectorAll('.individual-book').forEach(section => { section.hidden = !section.querySelector('.entry:not([hidden])'); });
    panels.merged.hidden = state.view !== 'merged'; panels.individual.hidden = state.view !== 'individual';
    const count = results[state.view].length; const total = state.view === 'merged' ? model.groups.length : model.books.get(state.book).items.length;
    status.innerHTML = count === 0
      ? '<strong>0</strong> biblijskih odlomaka'
      : count === total
        ? `Svih <strong>${total}</strong> biblijskih odlomaka`
        : `<strong>${count} / ${total}</strong> biblijskih odlomaka`;
    document.getElementById('no-results').hidden = count !== 0;
    printButton.hidden = count === 0;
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
  function reset() { clearTimeout(searchTimer); state.query = ''; state.view = 'merged'; state.book = ''; state.categories = []; state.chapter = ''; search.value = ''; chapterOptions(); renderFilters(); }
  function goTo(id, scroll = true) {
    id = resolveId(model, id);
    const group = model.groupMap.get(id), original = model.originalMap.get(id) || model.individualMap.get(id);
    if (!group && !original) return;
    clearTimeout(searchTimer); state.query = ''; state.categories = []; state.chapter = ''; search.value = '';
    if (original) { state.view = 'individual'; state.book = original.book; }
    else { state.view = 'merged'; state.book = ''; }
    chapterOptions(); renderFilters(false);
    history.replaceState(null, '', location.pathname + '#' + id); updateUrl();
    const node = document.getElementById(model.sourceToIndividual.get(id) || id);
    if (scroll) requestAnimationFrame(() => { node.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); });
  }
  evandeljeButtons.forEach(button => button.addEventListener('change', () => {
    clearTimeout(searchTimer);
    state.book = button.value;
    state.view = state.book ? 'individual' : 'merged';
    state.chapter = '';
    chapterOptions();
    renderFilters(false);
    updateUrl(true);
  }));
  searchForm.addEventListener('submit', submitSearch);
  search.addEventListener('input', () => { hideSearchFeedback(); clearTimeout(searchTimer); state.query = search.value; searchTimer = setTimeout(() => renderFilters(), 100); });
  search.addEventListener('keydown', event => { if (event.key === 'Escape') hideSearchFeedback(); });
  document.addEventListener('pointerdown', event => { if (!search.closest('.search-control').contains(event.target)) hideSearchFeedback(); });
  chapterSelect.addEventListener('change', () => { state.chapter = chapterSelect.value; renderFilters(); });
  stageChips.addEventListener('click', event => {
    const button = event.target.closest('[data-category]');
    if (!button || !stageChips.contains(button)) return;
    state.categories = toggleCategory(model, state.categories, button.dataset.category);
    renderFilters();
  });
  document.getElementById('reset-filters').addEventListener('click', reset);
  document.querySelector('[data-reset-reader]').addEventListener('click', reset);
  const printDocument = document.getElementById('evandelje-print');
  const printLogo = document.querySelector('.site-header .brand img');
  const screenTitle = document.title;

  function preparePrint() {
    const selection = { ...state, query: search.value.trim() };
    const rows = filterModel(model, selection)[selection.view];
    const { title, html } = renderEvandeljePrint(model, selection, rows, printLogo?.currentSrc || printLogo?.src);
    printDocument.innerHTML = html;
    document.title = title;
  }

  window.addEventListener('beforeprint', preparePrint);
  window.addEventListener('afterprint', () => {
    printDocument.replaceChildren();
    document.title = screenTitle;
  });
  printButton.addEventListener('click', () => window.print());
  function hashTarget() { try { return decodeURIComponent(location.hash.slice(1)); } catch { return ''; } }
  window.addEventListener('hashchange', () => goTo(hashTarget()));
  const sourceNotes = document.getElementById('source-notes-content');
  sourceNotes.innerHTML = '<p><strong>SVI</strong> prikazuje sva četiri Evanđelja zajedno. Odabirom imena evanđelista možete pratiti odlomke redom iz njegova Evanđelja i odabrati poglavlje.</p><p>U objedinjenom pregledu možete odabrati jednu ili više biblijskih cjelina. Dugme <strong>SVE</strong> vraća prikaz svih biblijskih cjelina. Pretraga dodatno sužava prikaz, a dugme <strong>Ispis</strong> priprema trenutačni popis.</p><p>Reference otvaraju biblijske odlomke u mrežnoj Bibliji KS. Prelaskom miša ili fokusom na pojedinu referencu možete vidjeti njezin izvorni naslov odlomka i glavni naslov pripadajuće cjeline. Izvorni i glavni naslovi preuzeti su iz <a href="https://biblija.ks.hr/">mrežne Biblije Kršćanske sadašnjosti</a>.</p>';
  const hideReferenceTooltip = setupReferenceTooltips(reader);
  const hideRelatedTitles = setupRelatedTitles(reader, relatedTitles, hideReferenceTooltip);
  search.value = state.query; chapterOptions(); renderFilters();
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
  const section = document.createElement('span');
  section.className = 'reference-tooltip-section';
  tooltip.append(book, title, section, label);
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
    if (active && !tooltip.hidden) positionReferencePopup(tooltip, active);
  }
  function show(ref) {
    if (!ref || !reader.contains(ref) || dismissed === ref) return;
    clearTimeout(hideTimer);
    if (active !== ref) hide();
    active = ref;
    book.replaceChildren(evandeljeBookBadge(ref.dataset.refBook));
    title.textContent = ref.dataset.refTitle;
    section.textContent = ref.dataset.refSection ? 'Biblijska cjelina: ' + ref.dataset.refSection : '';
    section.hidden = !ref.dataset.refSection;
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


function positionReferencePopup(tooltip, anchor) {
    const viewportWidth = document.documentElement.clientWidth || innerWidth;
    const viewportHeight = document.documentElement.clientHeight || innerHeight;
    const maxWidth = matchMedia('(max-width: 760px)').matches ? 300 : 330;
    tooltip.style.maxWidth = `${Math.max(1, Math.min(maxWidth, viewportWidth - 24))}px`;
    const bounds = anchor.getBoundingClientRect();
    const height = tooltip.offsetHeight, width = tooltip.offsetWidth;
    const left = Math.max(12, Math.min(viewportWidth - width - 12, bounds.left + bounds.width / 2 - width / 2));
    const above = bounds.top >= height + 18;
    const top = above ? bounds.top - height - 10 : bounds.bottom + 10;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, Math.min(viewportHeight - height - 8, top))}px`;
    tooltip.dataset.placement = above ? 'above' : 'below';
}

function setupRelatedTitles(reader, titles, hideReferenceTooltip) {
  const popup = document.createElement('div');
  popup.id = 'related-title-popup';
  popup.className = 'reference-tooltip related-title-popup';
  popup.setAttribute('role', 'region');
  popup.setAttribute('aria-label', 'Ostali naslovi odlomka');
  popup.hidden = true;
  document.body.append(popup);
  let active;
  const hide = () => {
    active?.setAttribute('aria-expanded', 'false');
    active = undefined;
    popup.hidden = true;
  };
  const position = () => {
    if (active) positionReferencePopup(popup, active);
  };
  reader.addEventListener('click', event => {
    const trigger = event.target.closest('.more-titles');
    if (!trigger) return;
    if (active === trigger) { hide(); return; }
    hide();
    hideReferenceTooltip();
    active = trigger;
    trigger.setAttribute('aria-expanded', 'true');
    popup.replaceChildren();
    for (const entry of titles.get(trigger.dataset.related)) {
      const item = document.createElement('div');
      const book = document.createElement('span');
      book.className = 'reference-tooltip-book';
      book.append(...evandeljePriority.filter(code => entry.books.has(code)).map(evandeljeBookBadge));
      const title = document.createElement('strong');
      title.textContent = entry.title;
      item.append(book, title);
      popup.append(item);
    }
    popup.hidden = false;
    position();
  });
  document.addEventListener('pointerdown', event => {
    if (active && !active.contains(event.target) && !popup.contains(event.target)) hide();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active) {
      const trigger = active;
      hide();
      trigger.focus();
    }
  });
  window.addEventListener('resize', position, { passive: true });
  window.addEventListener('scroll', position, { passive: true, capture: true });
  window.addEventListener('blur', hide);
  return hide;
}
