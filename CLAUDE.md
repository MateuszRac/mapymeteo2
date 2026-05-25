# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

`mapymeteo_v2` is a Polish weather data processing and visualization platform. It aggregates GRIB2 forecast data from three numerical weather prediction (NWP) models and processes them for analysis and visualization. The project is in early development — `src/` is currently empty and `tests/` contains exploratory Jupyter notebooks.

## Data Sources

All weather data lives under `data/`, organized by provider:

| Directory | Source | Model | Description |
|-----------|--------|-------|-------------|
| `data/imgw/arome/` | IMGW (Polish meteorological institute) | AROME | High-resolution convective model (~2.5 km), covers Poland |
| `data/dwd/icon/` | DWD (German weather service) | ICON-EU-EPS | European ensemble prediction system, icosahedral grid |
| `data/gfs/ensembless/` | NOAA | GFS Ensemble | Global ensemble average (0.25° resolution) |

**File format:** All weather data files are GRIB2. Python libraries expected for reading them: `eccodes`, `cfgrib`, or `pygrib`.

### File naming conventions

- **AROME:** `fc{YYYYMMDD}_{HH}+{LLL}gl` — e.g. `fc20260514_18+001gl` = 2026-05-14 18 UTC run, +1 h forecast
- **ICON-EU-EPS:** `icon-eu-eps_europe_icosahedral_single-level_{YYYYMMDDHH}_{LLL}_{param}.grib2`
- **GFS:** `geavg.t{HH}z.pgrb2s.{res}.f{LLL}` — standard NOMADS naming

## Project Structure

```
src/
  nwp/
    __init__.py   → eksportuje klasę NWP
    core.py       → klasa NWP z metodami dwd_list_files i dwd_download
data/             → surowe pliki GRIB2, pogrupowane wg modelu
tests/            → notebooki Jupyter i output PNG do analiz eksploracyjnych
```

## Environment

External API credentials are stored in `.env` at the project root. Keys present:

- `GUS_BDL_KEY` — GUS BDL (Polish Central Statistical Office, Local Data Bank)
- `GUS_DBW_KEY` — GUS DBW database
- `OPENAI_API_KEY` — OpenAI
- `META_*` — Meta/Facebook Graph API tokens

Load with `python-dotenv` (`load_dotenv()`) before using any of these in code.

## Development Environment

This project runs on **Windows 11** with **PowerShell** as the shell. Use PowerShell syntax in scripts and commands. Jupyter notebooks use a Python kernel.

When working with GRIB2 files, prefer `cfgrib` (xarray-based) for array-level work and `eccodes` for low-level message iteration.