"""One merged event list. Gospel priority is always Mt, Mk, Lk, Iv.
An already-covered parallel never moves the event later or creates a second card.
"""
from collections import defaultdict
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'assets/data/evandelja.json'
CODES = ('MT', 'MK', 'LK', 'IV')


def position(ref):
    return ref['chapter'] * 1000 + ref['start']


def phase(ref):
    """Broad narrative periods, not speculative dates for individual teachings."""
    book, at = ref['book'], position(ref)
    limits = {
        'MT': [(3001, 1), (4012, 2), (19001, 4), (21001, 5), (26001, 6), (26036, 7), (28001, 8)],
        'MK': [(1014, 2), (10001, 4), (11001, 5), (14001, 6), (14032, 7), (16001, 8)],
        'LK': [(1005, 0), (3001, 1), (4014, 2), (9051, 4), (19028, 5), (22001, 6), (22039, 7), (24001, 8)],
        'IV': [(1019, 0), (5001, 3), (7001, 4), (12001, 5), (13001, 6), (18001, 7), (20001, 8)],
    }
    return next((value for boundary, value in limits[book] if at < boundary), 9)


def build_order(groups):
    priority = list(CODES)
    primary = priority[0]
    by_id = {g['id']: g for g in groups}
    phases, owners = {}, {}
    for group in groups:
        book = next(b for b in priority if any(r['book'] == b for r in group['references']))
        owners[group['id']] = priority.index(book)
        phases[group['id']] = phase(min((r for r in group['references'] if r['book'] == book), key=position))
    edges = {g['id']: set() for g in groups}
    rejected = []

    def reachable(start, target):
        todo, seen = [start], set()
        while todo:
            node = todo.pop()
            if node == target:
                return True
            if node not in seen:
                seen.add(node)
                todo.extend(edges[node])
        return False

    for book in priority:
        sequence = sorted(
            (g for g in groups if any(r['book'] == book for r in g['references'])),
            key=lambda g: (min(position(r) for r in g['references'] if r['book'] == book), g['id']),
        )
        for before, after in zip(sequence, sequence[1:]):
            a, b = before['id'], after['id']
            if phases[a] > phases[b] or reachable(b, a):
                assert book != primary, ('Primary Gospel order conflict', primary, a, b)
                rejected.append({'book': book, 'before': a, 'after': b})
        # A later placement of a parallel teaching must not detach the
        # surrounding unshared paragraphs from their own Gospel's context.
        for period in sorted(set(phases.values())):
            same_period = [g for g in sequence if phases[g['id']] == period]
            for before, after in zip(same_period, same_period[1:]):
                a, b = before['id'], after['id']
                already_covered_earlier = (
                    owners[b] < priority.index(book)
                    and by_id[a].get('chronology_anchor', 1000) > by_id[b].get('chronology_anchor', 1000)
                )
                if already_covered_earlier or reachable(b, a):
                    assert book != primary
                    conflict = {'book': book, 'before': a, 'after': b}
                    if conflict not in rejected:
                        rejected.append(conflict)
                else:
                    edges[a].add(b)
    incoming = defaultdict(int)
    for next_ids in edges.values():
        for target in next_ids:
            incoming[target] += 1
    remaining, ordered = set(by_id), []
    anchors = {}

    def upcoming_anchor(node):
        if node not in anchors:
            anchors[node] = min([by_id[node].get('chronology_anchor', 1000)] +
                                [upcoming_anchor(target) for target in edges[node]])
        return anchors[node]

    while remaining:
        ready = [node for node in remaining if incoming[node] == 0]
        assert ready, 'Unexpected reading-order cycle'
        chosen = min(ready, key=lambda node: (phases[node], upcoming_anchor(node), by_id[node].get('chronology_anchor', 1000), node))
        ordered.append(chosen)
        remaining.remove(chosen)
        for target in edges[chosen]:
            incoming[target] -= 1
    return ordered, rejected


def main():
    data = json.loads(DATA.read_text(encoding='utf-8-sig'))
    prologues = [g for g in data['groups'] if g['title'].strip().casefold() == 'proslov']
    assert prologues
    main_prologue = prologues[0]
    for other in prologues[1:]:
        for key in ('source_ids', 'references', 'stage_ids'):
            main_prologue[key].extend(x for x in other[key] if x not in main_prologue[key])
        data['legacy_aliases'][other['id']] = main_prologue['id']
        data['groups'].remove(other)
    main_prologue['match_type'] = 'zajednicki_naslov'
    main_prologue['notes'] = ['Dva izvorna proslova pod jednim zajedničkim naslovom; nisu isti tekst.']
    main_prologue['titles'] = ['PROSLOV']
    event_ids, conflicts = build_order(data['groups'])
    data.pop('reading_orders', None)
    data.pop('default_reading_order', None)
    data['event_order'] = {'gospel_priority': list(CODES), 'rule': 'An event appears once; all Gospel parallels are attached at its first placement.'}
    order = {key: index for index, key in enumerate(event_ids)}
    data['groups'].sort(key=lambda g: order[g['id']])
    for number, group in enumerate(data['groups'], 1):
        group['number'] = number
    for stage in data['stages']:
        stage['group_ids'] = [g['id'] for g in data['groups'] if stage['id'] in g['stage_ids']]
    data['stages'].sort(key=lambda stage: min(order[key] for key in stage['group_ids']))
    data['version'] = '1.8'
    data['sourceNotes'] = [
        'Izvorni naslovi i veliki naslovi preuzeti su iz mrežne Biblije Kršćanske sadašnjosti: https://biblija.ks.hr/ .',
        'Svaki povezani događaj ili pouka prikazan je jednom. Uz njega su odmah pridružene sve njegove paralele u ostalim Evanđeljima. Već prikazani odlomak kasnije se ne ponavlja.',
        'Prednost pri povezivanju te redoslijed naslova i referenci slijede biblijski red: Matej, Marko, Luka, Ivan. Proslovi otvaraju pregled, a oba rodoslovlja stoje zajedno uz Matejev početak.',
        'Svaki različiti izvorni naslov naveden je jednom, odvojen znakom |. Jednaki naslovi različitih događaja ostaju zasebno.',
        'Chip drugog Evanđelja vodi na paralelni odlomak bez obzira na to gdje se on nalazi u njegovu izvornom slijedu. Za neprekinuti izvorni slijed odaberi Po evanđelistima.',
        'Glavni naslovi služe kao filteri. Jedna povezana stavka može pripadati više izvornih velikih cjelina, ali se u prikazu Sve pojavljuje samo jednom.',
        'Na referenci su uvijek vidljivi Evanđelje, poglavlje i redci. Oblačić na hoveru ili fokusu prikazuje izvorni naslov baš tog Evanđelja.',
        'Kad se odlomak proteže preko dva biblijska poglavlja, svako poglavlje ima zasebnu referencu. Kad jedan izvorni naslov obuhvaća više paralelnih odlomaka, svi izvorni naslovi i reference ostaju sačuvani.',
    ]
    data['audit'].update(merged_group_count=len(data['groups']), main_filter_count=len(data['stages']),
                         multi_gospel_groups=sum(len({r['book'] for r in g['references']}) > 1 for g in data['groups']),
                         reading_order_method='One connected event order; canonical Gospel priority MT MK LK IV; previously covered parallels do not move an event later',
                         parallel_position_differences=conflicts)
    data['audit'].pop('source_order_conflicts', None)
    DATA.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    manifest_path = ROOT / 'assets/data/manifest.json'
    manifest = json.loads(manifest_path.read_text())
    manifest['datasets']['evandelja']['version'] = data['version']
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', newline='\n')
    print(json.dumps({'groups': len(data['groups']), 'parallel_position_differences': len(conflicts)}))


if __name__ == '__main__':
    main()
