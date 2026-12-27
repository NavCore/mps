import { escapeHtml as esc, evandeljeNames, evandeljePassageTitles } from './evandelja-core.js?v=1.11.4-evandelje';

function readingCount(count) {
  const last = count % 10;
  const teen = count % 100 >= 11 && count % 100 <= 14;
  const noun = !teen && last === 1 ? 'odlomak' : !teen && last >= 2 && last <= 4 ? 'odlomka' : 'odlomaka';
  return `${count} ${noun}`;
}

function printRow(row, bookMap) {
  const [primary, ...alternatives] = evandeljePassageTitles(row.references);
  const titles = alternatives.map(({ title, books }) => {
    const labels = [...books].map(code => bookMap.get(code).name);
    return `<p class="evandelje-print-parallel"><strong>${esc(labels.join(', '))}</strong> · ${esc(title)}</p>`;
  }).join('');
  const refs = row.book ? row.references : row.references.filter(ref => !ref.chip_continuation);
  const references = refs.map(ref => {
    const label = row.book ? ref.label : ref.chip_label || ref.label;
    return `<a class="evandelje-print-chip" data-evandelje="${esc(ref.book)}" href="${esc(ref.url)}">${esc(label)}</a>`;
  }).join('');
  return `<article class="evandelje-print-row"><span class="evandelje-print-number">${row.number}.</span>
    <div><h3>${esc(primary?.title || row.title)}</h3>${titles}<div class="evandelje-print-refs">${references}</div></div>
    <span class="evandelje-print-check" aria-hidden="true"></span></article>`;
}

export function renderEvandeljePrint(model, selection, rows, logo) {
  const { book, chapter, categories, query } = selection;
  const title = evandeljeNames([book])[0] || 'Proputuj Evanđeljima';
  if (!rows.length) return { title, html: '' };

  const filters = book ? (chapter ? [`${chapter}. poglavlje`] : []) :
    categories.map(id => model.categoryMap.get(id).title);
  if (query) filters.push(`Pretraga „${query}”`);
  const present = new Set(rows.flatMap(row => row.references.map(ref => ref.book)));
  const legend = !book && present.size > 1
    ? `<p class="evandelje-print-legend" aria-label="Boje evanđelista">${[...model.books.values()]
      .filter(evandelje => present.has(evandelje.code))
      .map(evandelje => `<span class="evandelje-print-chip" data-evandelje="${esc(evandelje.code)}">${esc(evandelje.name)}</span>`).join('')}</p>`
    : '';

  const count = readingCount(rows.length);
  const header = filters.length
    ? `<header class="evandelje-print-header"><h1>${esc(title)}</h1>
        <p>Odabrani odlomci za čitanje · ${count}</p>
        <p class="evandelje-print-filters">${esc(filters.join(' · '))}</p>${legend}</header>`
    : `<header class="evandelje-print-cover">
        ${logo ? `<img src="${esc(logo)}" alt="" width="110" height="110">` : ''}
        <p class="evandelje-print-brand">Moj Prozor Svjetla</p><h1>${esc(title)}</h1>
        <p class="evandelje-print-subtitle">${count} za svakodnevno čitanje</p>
        <div class="evandelje-print-ornament" aria-hidden="true"><span></span></div>
        <p class="evandelje-print-description">${book
          ? 'Potpuni popis odlomaka u redoslijedu evanđelja.'
          : 'Četiri Evanđelja prate Isusov život kronološkim redom.'}
          Pronađi odlomak prema obojenoj referenci i označi ga kad ga pročitaš.</p>
        ${legend}<p class="evandelje-print-name">Ime <span></span></p></header>
        <header class="evandelje-print-header evandelje-print-list"><h2>Popis odlomaka</h2></header>`;
  return { title, html: header + `<div class="${filters.length ? 'evandelje-print-excerpt' : ''}">${rows.map(row => printRow(row, model.books)).join('')}</div>` };
}
