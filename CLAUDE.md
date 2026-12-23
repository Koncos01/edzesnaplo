# Edzésnapló

Saját használatú, iPhone-ra telepített magyar PWA (React, TypeScript, Vite, Dexie). Nincs backend.
A felhasználó kezdő: a teendőket lépésenként, magyarul kell leírni. PowerShellben `npm.cmd` kell `npm` helyett.

## Minden lépésre érvényes szabályok

- A meglévő adatok változatlanul maradjanak meg. Kiadott adatbázis-verziót (`src/db/db.ts`) nem írunk át,
  csak újat adunk a lista végére. Táblát nem törlünk.
- A régi exportfájlok importálhatók maradjanak, az új adatok kerüljenek be az exportba. Mindkettőt teszt védi.
- A napló net nélkül is teljesen működjön.
- Lépésenként külön commit, tesztekkel. Csak zöld teszt és build után jöhet a következő lépés.
- Hiba vagy elakadás esetén megállunk, és szólunk.
- A kihagyott nap és a meg nem adott érték hiányzó adat, nem 0.
- Amit az app nem ért, azt nem találgatja.

## Kiadás

1. Teszt és build: `npm test`, `npm run build`.
2. Az előző kiadásról való frissítés kipróbálása böngészőben, mentett adatokkal és net nélkül is.
3. Verzióemelés a `package.json`-ban, feltöltés a `main` ágra, a GitHub Actions ellenőrzése.
4. iPhone-os ellenőrzőlista kezdőknek, majd megállás a visszajelzésig.

## Buktatók

- A szövegmezők betűmérete legalább 16 px, különben az iPhone belenagyít.
- A megosztás menüt közvetlenül a koppintásból kell nyitni, előtte várakozás nélkül.
- Az új verzió csak az „Új verzió elérhető” gombra léphet életbe (`src/pwa/sw.ts`).
