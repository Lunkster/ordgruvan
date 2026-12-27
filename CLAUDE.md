# Instruktioner för Claude – Ordgruvan

- Läs först Obsidian `Projekt/Ordgruvan/Ordgruvan.md` (tågordning, logg).
- Följ skillen `obsidian-projekt`: temporära filer i `~/Dokument/Claude/ordspel/`, aldrig i Obsidian.
- Databasen är schemat `ordgruvan` i Supabase-projektet `tht` (`nlvgisjssbjethumvgdz`) – rör aldrig golfens tabeller i `public` eller andra scheman.
- Schemaändringar: ny numrerad fil i `supabase/` + `apply_migration` (namn `ordgruvan_NN_...`). Kör `get_advisors` efteråt. Uppdatera `docs/datamodell.md` och kopian i Obsidian.
- Poäng lagras aldrig – de räknas i vyerna med `ordgruvan.ordpoang()`. Samma formel finns i `app.js` (`base`/`pts`) och måste ändras på båda ställena.
- Ingen inloggning: spelare + fyrsiffrig PIN (bcrypt-hash i `spelare.pin_hash`, anon får inte läsa kolumnen). All skrivning via funktionerna `ny_spelare`, `starta_runda`, `spara_runda`.
- Anrop mot PostgREST kräver `Accept-Profile: ordgruvan` och `Content-Profile: ordgruvan`.
- Spelplaner och ordlista byggs med `verktyg/` (se README). Ändras planerna ändras spelen som redan spelats – gör det inte efter start utan att fråga.
- Speltiden är 240 s (`SECS` i `app.js`); servern godtar ord fram till 255 s (`spara_runda` och `v_runda`). Ändra på båda ställena.
- Versionsnummer i `index.html` (`?v=`), `VER` i `app.js`, sidfoten och `CACHE` i `sw.js` ändras vid varje release.
- PWA (v0.5.0): `manifest.webmanifest`, `sw.js` och ikonerna i `ikoner/` (ritade med `verktyg/ikon.html`). Allt med `?v=` cachas för alltid, så filer som laddas utan `?v=` (förutom sidan själv) ska inte ändras utan versionsbyte.
- Nyheter (i-knappen): skriv i Obsidian `Ordgruvan - Nyheter.md`, kör sedan `python3 verktyg/nyheter.py` (bygger `data/nyheter.json`) och committa filen.
- Spelar- och bansidor (v0.6.0) nås med `#spelare/ID` och `#plan/N`. Bansidans bokstäver och ord visas bara för den som själv har spelat planen.
- Testa med `tests/attrapp.html` (fångar alla Supabase-anrop, rör aldrig databasen) före commit.
- Reservläge (`reserv.js`): `?reserv=1` läser från en skrivskyddad kopia om Supabase ligger nere, `?reserv=0` går tillbaka. Reservens adress får **aldrig** stå i repot – appen frågar efter den. Nya databasanrop ska gå via `hamta()` och allt som skriver ska börja med `stoppaSkrivning()`.
