# Edzésnapló

Magyar nyelvű, saját használatú edzés- és makrónapló. Az iPhone kezdőképernyőjére telepíthető, és net nélkül is működik.
Az adatok csak a telefonon vannak, a biztonsági mentést az app exportja adja.

## Fejlesztés

```
npm install
npm run dev      # helyi futtatás
npm test         # tesztek
npm run build    # kiadható változat
```

## Ételadatok forrása és licence

| Fájl | Tartalom | Forrás és licenc |
|---|---|---|
| `data/alapetelek.json` | Alapételek és kész ételek, **becsült** értékekkel | [USDA FoodData Central, SR Legacy](https://fdc.nal.usda.gov/) (közkincs, CC0). A kész ételek a `scripts/alapetelek-lista.mjs` receptjeiből számolt értékek, a receptek saját becslések. |
| `data/lidl.json`, `data/lidl-nevek.json` | Lidl-termékek magyar névvel | © [Open Food Facts](https://world.openfoodfacts.org) közreműködői, [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/1-0/). A két fájl ebből az adatbázisból készült, és ugyanezen licenc alatt használható tovább. |

Az értékek 100 g-ra (folyadéknál 100 ml-re) szólnak. Az Open Food Facts adatait önkéntesek töltik fel, ezért hibásak vagy
elavultak lehetnek: a csomagoláson lévő érték a mérvadó. A válogatás összesítése: `data/osszesites.md`.

### Az adatfájlok újraépítése

Nem része a buildnek, csak akkor kell, ha a lista változik.

```
node scripts/alapetelek.mjs         # a .cache/usda mappába kicsomagolt SR Legacy CSV-kből
node scripts/lidl-letoltes.mjs      # az Open Food Facts teljes adatfájljából
node scripts/lidl-valogatas.mjs
```
