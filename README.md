# Moj Prozor Svjetla

Cjelovit projekt za **https://mojprozorsvjetla.com**, pripremljen za postojeći GitHub Pages / Jekyll način objave. HTML, CSS i JavaScript; bez vanjskih biblioteka, vanjskih fontova i obvezne instalacije paketa.

Za objavu pogledaj **OBJAVA.md**. Na poslužitelju nisu potrebni Node ni npm.

## Raspored stranice

- **MPS** `/` — predstavljanje aplikacije, mogućnosti, svih osam fotografija zaslona, priča o nastanku i poveznica na Evanđelja.
- **Evanđelja** `/evandelja/` — objedinjeni pregled i zasebni pregledi u dva taba na istoj stranici. Zajednička pretraga; objedinjeni pregled ima odabir poglavlja, a zasebni prikaz odabir Evanđelja i njegova poglavlja.
- **O projektu** `/o-projektu/` — autori, obiteljska fotografija na klik, izvor tekstova i kontakt.
- **Pravila privatnosti MPS aplikacije** `/pravila-privatnosti` — postojeći sadržaj pravila. Poveznica je u podnožju svih stranica.

Stare poveznice početne stranice `/#autori`, `/#izvor` i `/#kontakt` vode na pripadajuće mjesto stranice O projektu. Galerija podržava strelice tipkovnice, a prozori se zatvaraju gumbom X, tipkom Escape i klikom na pozadinu.

## Evanđelja i podaci

Sačuvano je svih **871 izvornih stavki**, **515 objedinjenih cjelina** i **25 poglavlja pregleda** iz prethodno pripremljenih materijala. Svaka izvorna stavka ima jedno glavno odredište u objedinjenom pregledu. Reference i dopunske reference ostaju sačuvane. Naslovi objedinjenih cjelina ažurirani su prema autorovim uputama. Sažeci nisu cjelovit biblijski prijevod; reference otvaraju mrežnu Bibliju Kršćanske sadašnjosti.

Pretraga prihvaća tekst s dijakritičkim znakovima i bez njih te reference poput `Mt 5,9`, `Mt5:9`, `Iv 2` i `Lk 5,1–11`. Referenca retka pronalazi i stavku čiji širi raspon sadrži taj redak. Više riječi traži se zajedno. Pretraga obuhvaća naslove i reference; potpuni tekst Biblije čita se na izvorniku.

Odabir Evanđelja postoji samo u zasebnom prikazu, lijevo od odabira poglavlja. Početni odabir je Sva Evanđelja; poglavlja su tada zaključana. Odabirom pojedinoga Evanđelja poglavlja se otključavaju. Poglavlje pregleda i poglavlje pojedinog Evanđelja pamte se zasebno pri prebacivanju tabova. Gumb za poništavanje vraća sve filtre. Ispis / PDF obuhvaća aktivni filtrirani pregled; otvorene pojedinosti ulaze u ispis. Veličina teksta je 12 pt, a referenci i brojeva najmanje 11 pt.

Svaka cjelina ima poveznicu `#`, a pretraga i filtri zapisuju se u adresu radi dijeljenja. Pojedinosti objedinjenog pregleda prikazuju izvorne naslove i reference koje otvaraju Bibliju KS.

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

Kod uređivanja sadržaja Evanđelja zadrži stabilne ID oznake i pripadnost svake izvorne stavke jednoj objedinjenoj cjelini.

## Lokalni pregled i provjera

Ako imaš Node.js 20 ili noviji, u raspakiranoj mapi pokreni:

```sh
node tools/preview.mjs
```

Zatim otvori **http://127.0.0.1:4173/**. Nije potreban `npm install`. Pregled zaustavi s Ctrl+C. Nakon promjene datoteka osvježi stranicu. Razvojni pregled podržava samo predloške koji se koriste u ovom projektu; GitHub pri objavi pokreće pravi Jekyll.

```sh
node --test tests/*.test.js
```

Sedam provjera obuhvaća potpunost i jedinstvenost povezivanja, filtre, pretragu, referentne raspone, interne poveznice i resurse stranica. Ručno su provjereni navigacija, galerija, prozori, prebacivanje tabova i mobilni raspored pri širini 390 px.

Nemoj otvarati glavni `index.html` dvoklikom: predloške mora obraditi Jekyll ili priloženi razvojni pregled.

## Objava

Datoteka `CNAME` čuva postojeću domenu. Projekt koristi isti Jekyll princip kao prethodna stranica; nemoj dodavati `.nojekyll`. Upute i kratka provjera nakon objave nalaze se u **OBJAVA.md**.
