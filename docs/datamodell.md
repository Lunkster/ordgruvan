# Datamodell – Ordgruvan

Schemat `ordgruvan` i Supabase-projektet `tht`. Helt åtskilt från golfens, skyttets och övriga scheman.

```mermaid
erDiagram
  spelare ||--o{ runda : spelar
  spelare {
    bigint id PK
    text namn "unik"
    text pin_hash "bcrypt, anon kan inte läsa"
    timestamptz skapad
  }
  runda {
    bigint spelare_id PK,FK
    int plan PK "1–10000"
    timestamptz startad
    timestamptz avslutad "null = pågår"
    text_arr ord "hittade ord i ordning"
    text_arr guldord "ord som gick genom guldrutan"
  }
```

## Vyer

| Vy | Innehåll |
| --- | --- |
| `v_runda` | En rad per runda: namn, klar (avslutad eller tiden ute), antal ord, poäng, längsta ord |
| `v_topplista` | En rad per spelare: planer, totalpoäng, snitt, bästa runda, flest ord, längsta ord |

## Funktioner

| Funktion | Vem | Gör |
| --- | --- | --- |
| `ordpoang(ord, guld)` | alla | Poäng för ett ord: 1 + n(n+1)/2 där n = längd − 4, ×2 för guld |
| `ny_spelare(namn, pin)` | anon | Skapar spelare, PIN fyra siffror |
| `kolla_pin(spelare, pin)` | anon | Sant om PIN stämmer |
| `starta_runda(spelare, pin, plan)` | anon | Skapar rundan – fel om planen redan är spelad |
| `spara_runda(spelare, pin, plan, ord, guldord, klar)` | anon | Sparar orden. Tar emot fram till 315 s efter start (speltid 300 s), därefter stängs rundan |

## Behörighet

RLS på båda tabellerna. Alla (anon) läser `runda` och `spelare` utom `pin_hash` (kolumnbehörighet). Ingen skriver direkt i tabellerna – allt går via funktionerna ovan (`security definer`).
