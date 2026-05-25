"""
Pipeline ICON-EU-EPS: pobieranie → ekstrakcja punktowa → statystyki → zapis do DB.

Przed pobraniem danych sprawdza przez API (check_run.php) które runy są już
przetworzone w bazie danych. Pomija runy już istniejące.

Uruchomienie:
    uv run python src/icon_pipeline.py
lub przez:
    sh/run.sh
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
from urllib.parse import urljoin

from dotenv import load_dotenv

load_dotenv()
sys.path.insert(0, str(Path(__file__).parent))

import requests as http
from nwp import NWP, clean_grib_dir, load_config

_DB_COLUMNS = [
    "model", "run_time", "forecast_time",
    "short_name", "target_name", "aggregation_type", "value",
]


# ─── HTTP helpers ─────────────────────────────────────────────────────────────

def _base_url(endpoint_url: str) -> str:
    """Zwraca bazowy URL folderu z plikami PHP (bez nazwy pliku)."""
    return endpoint_url.rsplit("/", 1)[0] + "/"


def is_run_processed(model: str, run_time: str, base_url: str, api_key: str) -> bool:
    """
    Sprawdza przez check_run.php czy dany run jest już w bazie danych.

    Returns
    -------
    bool
        ``True`` gdy run istnieje w DB.
        ``False`` gdy nie istnieje LUB gdy endpoint jest niedostępny
        (wtedy pipeline przetwarza run, a INSERT IGNORE ochroni przed duplikatami).
    """
    url = urljoin(base_url, "check_run.php")
    try:
        resp = http.get(
            url,
            params={"model": model, "run_time": run_time},
            headers={"X-API-Key": api_key},
            timeout=15,
        )
        resp.raise_for_status()
        data = resp.json()
        return bool(data.get("exists", False))
    except Exception as exc:
        print(f"  [OSTRZEŻENIE] check_run.php niedostępny: {exc}")
        print("  Kontynuuję – INSERT IGNORE ochroni przed duplikatami.")
        return False


def send_to_db(df, endpoint_url: str, api_key: str) -> None:
    payload = df.to_dict(orient="records")
    resp = http.post(
        endpoint_url,
        json=payload,
        headers={"X-API-Key": api_key},
        timeout=120,
    )
    resp.raise_for_status()
    result = resp.json()
    if not result.get("success"):
        raise RuntimeError(f"PHP zwrócił błąd: {result.get('error')}")
    print(f"  Zapisano {result.get('inserted', '?')} wierszy w bazie danych.")


# ─── Główny pipeline ──────────────────────────────────────────────────────────

def process_run(run_time, cfg: dict, nwp: NWP) -> dict:
    """
    Pobiera, przetwarza i zwraca gotowy DataFrame dla jednego runu.

    Returns
    -------
    dict z kluczami 'df' (DataFrame do wysłania) i 'save_dir' (do czyszczenia).
    """
    model = cfg.get("model", "icon-eu-eps")

    print(f"  Pobieranie plików GRIB...")
    df_downloaded = nwp.icon_fetch(run_time, cfg)
    print(f"    Pobrano {len(df_downloaded)} plików.")

    print(f"  Ekstrakcja wartości w punktach...")
    df_raw = nwp.icon_extract_points(
        grib_files=df_downloaded["grib_path"],
        grid_file=cfg["grid_file"],
        points=cfg["points"],
        n_neighbors=cfg["n_neighbors"],
    )
    print(f"    Odczytano {len(df_raw)} wierszy surowych danych.")

    print(f"  Obliczanie statystyk ensembla...")
    df_stats = nwp.icon_compute_stats(df_raw, cfg)
    print(f"    Wygenerowano {len(df_stats)} wierszy statystyk.")

    # Przygotuj DataFrame do wysłania
    df_out = df_stats.dropna(subset=["value"]).copy()
    df_out["model"]         = model
    df_out["run_time"]      = run_time.isoformat()
    df_out["forecast_time"] = df_out["forecast_time"].astype(str)
    df_out = df_out.rename(columns={"shortName": "short_name"})

    # Mapuj GRIB shortName → nazwę parametru z konfiguracji gdy się różnią.
    # "2t"/"tp" zostawiamy bez zmian (wsteczna kompatybilność z DB).
    _grib_to_param = {
        pcfg["grib_shortname"]: key
        for key, pcfg in cfg.get("parameters", {}).items()
        if pcfg.get("grib_shortname") and pcfg["grib_shortname"] != key
        and not pcfg.get("derived")
        and pcfg["grib_shortname"] not in ("2t", "tp")
    }
    if _grib_to_param:
        df_out["short_name"] = df_out["short_name"].replace(_grib_to_param)

    df_out = df_out[_DB_COLUMNS]
    return {"df": df_out, "save_dir": cfg["dwd"]["save_dir"]}


def main() -> None:
    endpoint_url = os.environ.get("PHP_ENDPOINT_URL", "")
    api_key      = os.environ.get("PHP_API_KEY", "")
    if not endpoint_url:
        raise RuntimeError("Brak PHP_ENDPOINT_URL w pliku .env")
    if not api_key:
        raise RuntimeError("Brak PHP_API_KEY w pliku .env")

    base_url = _base_url(endpoint_url)
    cfg      = load_config()
    nwp      = NWP()
    model    = cfg.get("model", "icon-eu-eps")

    # 1. Pobierz najnowszy kompletny run z serwera DWD
    print("Sprawdzanie dostępnych runów ICON-EU-EPS na serwerze DWD...")
    df_runs  = nwp.icon_list_runs(cfg)
    complete = df_runs[df_runs["is_complete"]]
    if complete.empty:
        print("Brak kompletnych runów na serwerze DWD. Przerywam.")
        return
    latest   = complete.iloc[0]
    run_time = latest["run_time"]
    print(f"  Najnowszy kompletny run: {run_time} (slot {latest['hour']} UTC)")

    # 2. Sprawdź czy ten run jest już w bazie danych
    run_time_str = str(run_time).replace("T", " ").split("+")[0].split(".")[0]
    print(f"Sprawdzanie czy run {run_time_str} jest już przetworzony...")
    if is_run_processed(model, run_time_str, base_url, api_key):
        print("  Run już istnieje w bazie danych. Nic do zrobienia.")
        return
    print("  Run nie istnieje w bazie – rozpoczynam przetwarzanie.")

    # 3. Pobierz, przetwórz i wyślij
    save_dir = cfg["dwd"]["save_dir"]
    try:
        result = process_run(run_time, cfg, nwp)
        df_out = result["df"]

        print(f"Wysyłanie {len(df_out)} wierszy do: {endpoint_url}")
        send_to_db(df_out, endpoint_url, api_key)

    finally:
        deleted = clean_grib_dir(save_dir)
        if deleted:
            print(f"Usunięto {len(deleted)} plików GRIB.")

    print("Gotowe.")


if __name__ == "__main__":
    main()
