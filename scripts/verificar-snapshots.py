"""Confere arquivos publicados pelos timers antes da cópia Restic."""
import re
import sqlite3
from contextlib import closing
import time
from datetime import datetime
from pathlib import Path

FORMATOS = {
    "dooria": ("dump", b"PGDMP"),
    "cloudreve": ("db", b"SQLite format 3\0"),
    "mikrodash": ("db", b"SQLite format 3\0"),
}


def verificar(raiz, estado, banco, agora):
    ext, assinatura = FORMATOS[banco]
    marca = estado / f"{banco}-db-snapshot-last"
    if marca.is_symlink() or not marca.is_file():
        raise ValueError("registro de sucesso ausente ou inválido")
    texto = marca.read_text(encoding="ascii").strip()
    if not re.fullmatch(r"[0-9]{1,11}", texto):
        raise ValueError("registro de sucesso inválido")
    publicado = int(texto)
    if not 0 <= agora - publicado <= 26 * 3600:
        raise ValueError("registro futuro ou anterior a 26 horas")
    pasta = raiz / banco
    arquivo = max(pasta.glob(f"{banco}-*.{ext}"), default=None)
    if not arquivo or arquivo.is_symlink() or not arquivo.is_file():
        raise ValueError("arquivo ausente ou inválido")
    data = datetime.strptime(arquivo.name, f"{banco}-%Y%m%d-%H%M%S.{ext}")
    info = arquivo.stat()
    for instante in (data.timestamp(), int(info.st_mtime)):
        if instante > agora or abs(instante - publicado) > 600:
            raise ValueError("arquivo e registro de sucesso divergentes")
    if info.st_size < (1024 if ext == "dump" else 512):
        raise ValueError("arquivo pequeno demais")
    with arquivo.open("rb") as entrada:
        if entrada.read(len(assinatura)) != assinatura:
            raise ValueError("formato inesperado")


    if ext == "db":
        uri = arquivo.resolve().as_uri() + "?mode=ro&immutable=1"
        with closing(sqlite3.connect(uri, uri=True)) as db:
            if db.execute("PRAGMA quick_check").fetchall() != [("ok",)]:
                raise ValueError("SQLite inconsistente")
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT GLOB 'sqlite_*'").fetchone():
                raise ValueError("Banco sem tabelas de aplicação")


def validar_todos(raiz, estado, agora):
    falhas = []
    for banco in FORMATOS:
        try:
            verificar(raiz, estado, banco, agora)
        except (sqlite3.Error, OSError, ValueError, OverflowError) as erro:
            falhas.append(f"{banco} — {erro}")
    return falhas


if __name__ == "__main__":
    erros = validar_todos(Path("/var/backups"), Path("/opt/docker/data/monitoring/state"),
                          int(time.time()))
    for mensagem in erros:
        print(mensagem)
    raise SystemExit(int(bool(erros)))
