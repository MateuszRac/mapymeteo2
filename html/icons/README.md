# Ikony pogodowe — Meteocons

Ikony pochodzą z pakietu npm **`@meteocons/svg-static`** (styl `fill`).
- Repozytorium: https://github.com/basmilius/weather-icons
- Licencja: MIT
- Wersja pobrana: `0.1.0`

## Pliki w tym folderze

| Plik SVG                     | Warunek wyświetlenia                             |
|-----------------------------|--------------------------------------------------|
| `thunderstorms-day-rain.svg` | Burza: P(thunder) ≥ 20%                         |
| `overcast-day-rain.svg`      | Silny deszcz: P(opad > 0.1 mm/h) ≥ 60%          |
| `overcast-day-drizzle.svg`   | Mżawka: P(opad > 0.1 mm/h) ≥ 30%               |
| `clear-day.svg`              | Słonecznie: indeks klarowności ≥ 60%             |
| `partly-cloudy-day.svg`      | Częściowe zachmurzenie: indeks klarowności ≥ 25% |
| `cloudy.svg`                 | Pochmurno: wszystkie pozostałe przypadki         |

## Jak zaktualizować ikony

```powershell
# Zainstaluj pakiet
npm install @meteocons/svg-static

# Skopiuj wybrane pliki z node_modules\@meteocons\svg-static\fill\
# Usuń node_modules po skopiowaniu
```

Wszystkie dostępne ikony: https://bas.dev/
