# Moj Prozor Svjetla

Cjelovit projekt za **https://mojprozorsvjetla.com**, pripremljen za postojeći GitHub Pages / Jekyll način objave. HTML, CSS i JavaScript; bez vanjskih biblioteka, vanjskih fontova i obvezne instalacije paketa.

Za objavu pogledaj **OBJAVA.md**. Na poslužitelju nisu potrebni Node ni npm.

## Raspored stranice

- **MPS** `/` — predstavljanje aplikacije, mogućnosti, svih osam fotografija zaslona, priča o nastanku i poveznica na Evanđelja.
- **Evanđelja** `/evandelja/` — objedinjeni pregled i zasebni pregledi u dva taba na istoj stranici. Zajednička pretraga i izbor Evanđelja; poglavlja prilagođena aktivnom prikazu.
- **O projektu** `/o-projektu/` — autori, obiteljska fotografija na klik, izvor tekstova i kontakt.
- **Pravila privatnosti MPS aplikacije** `/pravila-privatnosti` — postojeći sadržaj pravila. Poveznica je u podnožju svih stranica.

Stare poveznice početne stranice `/#autori`, `/#izvor` i `/#kontakt` vode na pripadajuće mjesto stranice O projektu. Galerija podržava strelice tipkovnice, a prozori se zatvaraju gumbom X, tipkom Escape i klikom na pozadinu.

## Evanđelja i podaci

Sačuvano je svih **871 izvornih stavki**, **515 objedinjenih cjelina** i **25 poglavlja pregleda** iz prethodno pripremljenih materijala. Svaka izvorna stavka ima jedno glavno odredište u objedinjenom pregledu. Naslovi, reference, napomene, dopunske reference i poveznice među cjelinama ostaju sačuvani. Sažeci nisu cjelovit biblijski prijevod; reference otvaraju mrežnu Bibliju Kršćanske sadašnjosti.

Objedinjeni redoslijed urednička je rekonstrukcija. Sačuvane su napomene o razlikama i nesigurnim povezivanjima. Provjera obuhvata svih stavki i referentnih raspona nije dokaz povijesne sigurnosti svakog kronološkog povezivanja.

Pretraga prihvaća tekst s dijakritičkim znakovima i bez njih te reference poput `Mt 5,9`, `Mt5:9`, `Iv 2` i `Lk 5,1–11`. Referenca retka pronalazi i stavku čiji širi raspon sadrži taj redak. Više riječi traži se zajedno. Pretraga obuhvaća naslove i reference; potpuni tekst Biblije čita se na izvorniku.

Izbor Evanđelja u objedinjenom pregledu prikazuje povezane cjeline i čuva reference drugih evanđelista za usporedbu. Poglavlje pregleda i poglavlje pojedinog Evanđelja pamte se zasebno pri prebacivanju tabova. Gumb za poništavanje vraća sve filtre. Ispis / PDF obuhvaća aktivni filtrirani pregled; otvorene pojedinosti ulaze u ispis.

Svaka cjelina ima poveznicu `#`, a pretraga i filtri zapisuju se u adresu radi dijeljenja. Iz pojedinosti se može izravno prijeći na povezanu stavku drugog prikaza.

Prvotni samostalni HTML pregledi dostupni su za preuzimanje na dnu stranice:

- `assets/downloads/evandelja-objedinjeno.html`
- `assets/downloads/evandelja-zasebno.html`

## Datoteke za uređivanje

| Datoteka | Sadržaj |
|---|---|
| `index.html` | Početna stranica MPS-a |
| `evandelja.html` | Sučelje pregleda i objašnjenje u prozoru |
| `o-projektu.html` | Autori, izvor i kontakt |
| `pravila-privatnosti.html` | Pravila privatnosti aplikacije |
| `_layouts/default.html` | Zajednički okvir i metapodaci |
| `_includes/header.html`, `_includes/footer.html` | Izbornik i podnožje |
| `assets/css/site.css` | Dizajn i mobilni raspored |
| `assets/js/site.js` | Izbornik, prozori i galerija |
| `assets/js/evandelja-data.js` | Jedinstveni izvor podataka za oba pregleda |
| `assets/js/evandelja-core.js` | Pretraga, filtri i kontrola povezivanja |
| `assets/js/evandelja.js` | Prikaz i interakcije čitača |

Kod uređivanja sadržaja Evanđelja zadrži stabilne ID oznake i pripadnost svake izvorne stavke jednoj objedinjenoj cjelini. Samostalni HTML pregledi su zasebne prethodne snimke; promjene glavnog skupa podataka ne mijenjaju ih automatski.

## Lokalni pregled i provjera

Ako imaš Node.js 20 ili noviji, u raspakiranoj mapi pokreni:

```sh
node tools/preview.mjs
```

Zatim otvori **http://127.0.0.1:4173/**. Nije potreban `npm install`. Pregled zaustavi s Ctrl+C. Nakon promjene datoteka osvježi stranicu. Razvojni pregled podržava samo predloške koji se koriste u ovom projektu; GitHub pri objavi pokreće pravi Jekyll.

```sh
node --test tests/*.test.js
```

Sedam provjera obuhvaća potpunost i jedinstvenost povezivanja, filtre, pretragu, referentne raspone, interne poveznice i resurse stranica. Ručno su provjereni navigacija, galerija, prozori, povezivanje pregleda i mobilni raspored pri širini 390 px.

Nemoj otvarati glavni `index.html` dvoklikom: predloške mora obraditi Jekyll ili priloženi razvojni pregled. Samostalni HTML pregledi iz mape `assets/downloads` mogu se otvarati izravno.

## Objava

Datoteka `CNAME` čuva postojeću domenu. Projekt koristi isti Jekyll princip kao prethodna stranica; nemoj dodavati `.nojekyll`. Upute i kratka provjera nakon objave nalaze se u **OBJAVA.md**.
