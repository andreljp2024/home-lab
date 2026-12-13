"""Validação sem escrita dos snapshots do LightNVR."""
import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path


def conferir(arquivo):
    minimo = int(os.getenv("LNS_MIN_STREAMS", "1"))
    if minimo < 1:
        raise ValueError("LNS_MIN_STREAMS deve ser positivo")
    uri = Path(arquivo).resolve().as_uri() + "?mode=ro&immutable=1"
    with closing(sqlite3.connect(uri, uri=True)) as db:
        tabelas = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {"streams", "recordings"} <= tabelas:
            raise ValueError("Esquema incompleto do LightNVR")
        total = db.execute("""
            SELECT count(*) FROM streams
            WHERE length(trim(name)) > 0 AND length(trim(url)) > 0
        """).fetchone()[0]
        if total < minimo:
            raise ValueError(f"Somente {total} câmeras configuradas, mínimo {minimo}")
        return total


if __name__ == "__main__":
    try:
        print(conferir(sys.argv[1]))
    except (ValueError, sqlite3.Error, OSError) as erro:
        sys.exit(f"Snapshot rejeitado: {erro}")
