import { escapeHtml as esc, gospelNames, gospelPassageTitles } from './evandelja-core.js?v=1.11.4-ispis';

function readingCount(count) {
  const last = count % 10;
  const teen = count % 100 >= 11 && count % 100 <= 14;
  const noun = !teen && last === 1 ? 'odlomak' : !teen && last >= 2 && last <= 4 ? 'odlomka' : 'odlomaka';
  return `${count} ${noun}`;
}

function printRow(row, bookMap) {
  const [primary, ...alternatives] = gospelPassageTitles(row.references);
  const titles = alternatives.map(({ title, books }) => {
    const labels = [...books].map(code => bookMap.get(code).name);
    return `<p class="gospel-print-parallel"><strong>${esc(labels.join(', '))}</strong> · ${esc(title)}</p>`;
  }).join('');
  const refs = row.book ? row.references : row.references.filter(ref => !ref.chip_continuation);
  const references = refs.map(ref => {
    const label = row.book ? ref.label : ref.chip_label || ref.label;
    return `<a class="gospel-print-chip" data-gospel="${esc(ref.book)}" href="${esc(ref.url)}">${esc(label)}</a>`;
  }).join('');
  return `<article class="gospel-print-row"><span class="gospel-print-number">${row.number}.</span>
    <div><h3>${esc(primary?.title || row.title)}</h3>${titles}<div class="gospel-print-refs">${references}</div></div>
    <span class="gospel-print-check" aria-hidden="true"></span></article>`;
}

export function renderGospelPrint(model, selection, rows, logo) {
  const { book, chapter, categories, query } = selection;
  const title = gospelNames([book])[0] || 'Proputuj Evanđeljima';
  if (!rows.length) return { title, html: '' };

  const filters = book ? (chapter ? [`${chapter}. poglavlje`] : []) :
    categories.map(id => model.categoryMap.get(id).title);
  if (query) filters.push(`Pretraga „${query}”`);
  const present = new Set(rows.flatMap(row => row.references.map(ref => ref.book)));
  const legend = !book && present.size > 1
    ? `<p class="gospel-print-legend" aria-label="Boje evanđelista">${[...model.books.values()]
      .filter(gospel => present.has(gospel.code))
      .map(gospel => `<span class="gospel-print-chip" data-gospel="${esc(gospel.code)}">${esc(gospel.name)}</span>`).join('')}</p>`
    : '';

  const count = readingCount(rows.length);
  const header = filters.length
    ? `<header class="gospel-print-header"><h1>${esc(title)}</h1>
        <p>Odabrani odlomci za čitanje · ${count}</p>
        <p class="gospel-print-filters">${esc(filters.join(' · '))}</p>${legend}</header>`
    : `<header class="gospel-print-cover">
        ${logo ? `<img src="${esc(logo)}" alt="" width="110" height="110">` : ''}
        <p class="gospel-print-brand">Moj Prozor Svjetla</p><h1>${esc(title)}</h1>
        <p class="gospel-print-subtitle">${count} za svakodnevno čitanje</p>
        <div class="gospel-print-ornament" aria-hidden="true"><span></span></div>
        <p class="gospel-print-description">${book
          ? 'Potpuni popis odlomaka u redoslijedu evanđelja.'
          : 'Četiri Evanđelja prate Isusov život kronološkim redom.'}
          Pronađi odlomak prema obojenoj referenci i označi ga kad ga pročitaš.</p>
        ${legend}<p class="gospel-print-name">Ime <span></span></p></header>
        <header class="gospel-print-header gospel-print-list"><h2>Popis odlomaka</h2></header>`;
  return { title, html: header + `<div class="${filters.length ? 'gospel-print-excerpt' : ''}">${rows.map(row => printRow(row, model.books)).join('')}</div>` };
}
