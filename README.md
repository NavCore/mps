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

Objedinjeni pregled sadrži **515 cjelina i 805 referenci**. Zasebni pregledi sadrže **805 stavki**: Matej 234, Marko 141, Luka 246 i Ivan 184. Svaka vidljiva referenca ima točno jednu pripadajuću stavku u odgovarajućem Evanđelju, s istim naslovom, rasponom redaka i poveznicom na Bibliju KS.

Oba prikaza nastaju iz istog popisa naslova i referenci. Naslov se uređuje samo jednom, u objedinjenoj cjelini, i automatski se prenosi u zasebne preglede i pretragu. Dopunske reference ranijih verzija sjedinjene su s glavnim popisom; nisu uklonjene. Zasebni pregledi slijede poglavlja i redoslijed redaka pojedinoga Evanđelja. Nepovezani rasponi ostaju odvojeni.

Izvornih 871 stavki i prethodna provjera obuhvata zadržani su u podacima radi starih poveznica i kontrole. Taj povijesni broj nije broj prikazanih stavki i ne prikazuje se korisnicima. Obuhvat redaka uspoređuje se prije i nakon promjene; nije uklonjen nijedan obuhvaćeni redak. Sažeci nisu cjelovit biblijski prijevod; potpuni tekst čita se na povezanom izvorniku.

Pretraga prihvaća hrvatske znakove i tekst bez njih te reference poput `Mt 5,9`, `Mt5:9`, `Iv 2` i `Lk 5,1-11`. Može se tražiti i oznaka objedinjene cjeline, primjerice `E-397`, u oba prikaza.

Odabir Evanđelja postoji samo u zasebnom prikazu. Početni odabir je Sva Evanđelja; poglavlja su tada zaključana. Odabirom Evanđelja poglavlja se otključavaju. Zajednička pretraga ostaje aktivna pri prebacivanju tabova, a odabrana poglavlja pamte se zasebno. Ispis / PDF obuhvaća trenutačno vidljivi pregled. Tekst se ispisuje veličinom 12 pt, a reference i brojevi najmanje 11 pt.

Cjeline i stavke zadržavaju stabilne ID oznake za izravno otvaranje; vidljivi gumbi sa znakom `#` nisu prikazani. Paneli s ponovljenim naslovima i referencama nisu prikazani. U prozoru „Kako čitati ovaj pregled Evanđelja” i odjeljku „Izvor i obuhvat pregleda” objašnjeni su prikaz i aktualni brojevi.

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

Za naslove i reference uređuju se samo `stages[].groups[].title` i `stages[].groups[].references` u `assets/js/evandelja-data.js`. Čitač iz njih izrađuje oba prikaza. Izvorne stavke u `books[].items[]` čuvaju stare ID oznake i reference; nemoj ih brisati. Novi prikaz čuva postojeće poveznice gdje god je moguće, a stare ID oznake vode na pripadajuću stavku.

## Lokalni pregled i provjera

Ako imaš Node.js 20 ili noviji, u raspakiranoj mapi pokreni:

```sh
node tools/preview.mjs
```

Zatim otvori **http://127.0.0.1:4173/**. Nije potreban `npm install`. Pregled zaustavi s Ctrl+C. Nakon promjene datoteka osvježi stranicu. Razvojni pregled podržava samo predloške koji se koriste u ovom projektu; GitHub pri objavi pokreće pravi Jekyll.

```sh
node --test tests/*.test.js
```

Petnaest provjera obuhvaća usklađenost naslova i prijenos promjene naslova u povezane stavke i pretragu, potpunost i jedinstvenost povezivanja, filtre, pretragu, referentne raspone, interne poveznice i resurse stranica. Ručno su provjereni navigacija, galerija, prozori, prebacivanje tabova i mobilni raspored pri širini 390 px.

Nemoj otvarati glavni `index.html` dvoklikom: predloške mora obraditi Jekyll ili priloženi razvojni pregled.

## Objava

Datoteka `CNAME` čuva postojeću domenu. Projekt koristi isti Jekyll princip kao prethodna stranica; nemoj dodavati `.nojekyll`. Upute i kratka provjera nakon objave nalaze se u **OBJAVA.md**.
