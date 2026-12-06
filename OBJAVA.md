# Objava na mojprozorsvjetla.com

Ovaj paket sadrži cijelu novu stranicu. Postojeća javna stranica nije promijenjena.

1. Raspakiraj ZIP. Unutra se nalazi kompletna mapa **mps** s cijelom stranicom: MPS sadržajem, svim slikama i novim pregledima Evanđelja.
2. Kopiraj **sav sadržaj iz raspakirane mape mps preko sadržaja svojega postojećeg projekta mps** i odaberi **Zamijeni sve**. Ako prenosiš izravno na GitHub, taj sadržaj ide u korijen postojećeg repozitorija, gdje je sada `index.html`. Prenesi sve datoteke i mape zajedno. Postojeća mapa `.git` ostaje na svojem mjestu.
3. Spremi promjene jednim commitom. Zadrži postojeće GitHub Pages postavke koje su objavljivale ovu Jekyll stranicu. Za objavu iz grane izvor je postojeća objavna grana i mapa `/ (root)`. `CNAME` mora i dalje sadržavati `mojprozorsvjetla.com`.
4. Kad GitHub označi objavu dovršenom, otvori stranicu i osvježi je s Ctrl+F5.

Nisu potrebni npm, novi hosting, baza podataka ni prepisivanje domene. **Nemoj dodavati `.nojekyll`**, jer se zajednički zaglavlje i podnožje sastavljaju Jekyllom.

## Provjeri nakon objave

- `https://mojprozorsvjetla.com/` — početna i galerija.
- `https://mojprozorsvjetla.com/evandelja/` — 515 objedinjenih cjelina i 871 zasebna stavka bez aktivnih filtera; prozor „Kako čitati ovaj pregled Evanđelja”.
- `https://mojprozorsvjetla.com/o-projektu/` — autori, izvor i kontakt.
- `https://mojprozorsvjetla.com/pravila-privatnosti` — pravila privatnosti aplikacije.

Provjeri i izbornik na mobitelu, pretragu te otvaranje referenci u Bibliji KS. Oba izvorna samostalna HTML pregleda mogu se preuzeti s dna stranice Evanđelja.

Ako poželiš vratiti prijašnju stranicu, u GitHubu vrati commit kojim je ova verzija unesena. Izvorni ZIP ostavi kao sigurnosnu kopiju.
