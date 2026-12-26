# Ordgruvan

Svenskt ordspel för familjen: dra fingret över 4×4 bokstäver och hitta så många ord du kan på 4 minuter.

- Ord med minst 4 bokstäver, rutorna måste sitta bredvid varandra (även diagonalt), varje ruta en gång per ord.
- Poäng: 4 bokstäver 1, 5 → 2, 6 → 4, 7 → 7, 8 → 11, 9 → 16 … Ord genom guldrutan ger dubbelt.
- 10 000 färdiga planer (minst 40 ord och ett ord på minst 7 bokstäver var). Alla spelar dem i samma ordning, ingen får samma plan två gånger.
- Topplista: totalpoäng, snitt, bästa runda, flest ord, längsta ord, och alla resultat per plan.

## Delar

| Del | Var |
| --- | --- |
| App | `index.html`, `app.js`, `style.css` – statisk sida på GitHub Pages |
| Planer | `data/planer.json` – `[bokstäver, guldrutans index]` per plan, plan 1 först |
| Ordlista | `data/ordlista.txt` – alla ord som finns på någon plan |
| Databas | schemat `ordgruvan` i Supabase-projektet `tht`, SQL i `supabase/` |
| App | `manifest.webmanifest`, `sw.js`, `ikoner/` – installerbar som app (PWA), startar utan nät |
| Nyheter | `data/nyheter.json` – byggs från Obsidian med `verktyg/nyheter.py`, visas under i-knappen |
| Attrapp | `tests/attrapp.html` – appen mot en låtsasdatabas i minnet |

## Bygga ordlista och planer

Källor: LibreOffice svenska ordlista (`sv_SE.dic`/`.aff`, LGPL) och frekvenslistan `sv_full.txt` från hermitdave/FrequencyWords (CC BY-SA 4.0).

```
python3 verktyg/expandera.py sv_SE.aff sv_SE.dic ord_alla.txt sv_full.txt
python3 verktyg/planer.py ord_alla.txt 10000 data/planer.json data/ordlista.txt
```

Planerna är deterministiska (samma frö per plannummer), men ändras ordlistan ändras planerna.

Balans (v0.2.0): varje 2×2-ruta har 1–2 vokaler, varje konsonant har minst en vokal bredvid sig och samma bokstav står aldrig bredvid sig själv. Bokstäverna viktas efter svensk Wordfeud-poäng (v0.4.0): svåra bokstäver (3 poäng eller mer, samt h) högst en av varje och högst tre per plan; g, k, m, o högst två av varje. Varje plan har minst 40 ord och ett ord på minst 7 bokstäver.
