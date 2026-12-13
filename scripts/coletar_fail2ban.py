"""Publica somente nomes e contadores, sem logs, usuários ou IPs."""
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

DESTINO = Path('/run/homelab-fail2ban/status.json')


def consultar(*args):
    return subprocess.check_output(
        ['/usr/bin/fail2ban-client', 'status', *args], timeout=3,
        text=True, stderr=subprocess.DEVNULL, env={**os.environ, 'LC_ALL': 'C'})


def coletar(ler=consultar):
    texto = ler()
    lista = re.search(r'Jail list:[ \t]*(.*)', texto)
    total = re.search(r'Number of jail(?:s)?:\s*(\d+)', texto)
    if not lista or not total:
        raise ValueError('Resumo indisponível')
    nomes = [n.strip() for n in lista[1].split(',') if n.strip()]
    if len(set(nomes)) != int(total[1]) or len(set(nomes)) != len(nomes):
        raise ValueError('Resumo inconsistente')
    jails = []
    for nome in sorted(nomes):
        if not re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}', nome):
            raise ValueError('Nome de jail inválido')
        dados = {'name': nome, 'failed': None, 'banned': None, 'totalBanned': None}
        try:
            saida = ler(nome)
            for campo, rotulo in [('failed', 'Currently failed'), ('banned', 'Currently banned'),
                                  ('totalBanned', 'Total banned')]:
                valor = re.search(rotulo + r':[ \t]*(\d+)[ \t]*$', saida, re.M)
                if valor:
                    dados[campo] = int(valor[1])
        except (OSError, subprocess.SubprocessError):
            pass
        jails.append(dados)
    return jails


def publicar(destino=DESTINO, ler=consultar):
    try:
        jails = coletar(ler)
    except (ValueError, OSError, subprocess.SubprocessError):
        jails = None
    with tempfile.NamedTemporaryFile('w', dir=destino.parent, delete=False) as arq:
        try:
            json.dump({'collectedAt': int(time.time()*1000), 'jails': jails}, arq)
            arq.flush()
            os.fchmod(arq.fileno(), 0o640)
            os.replace(arq.name, destino)
        finally:
            Path(arq.name).unlink(missing_ok=True)
    return jails is not None


if __name__ == '__main__':
    raise SystemExit(0 if publicar() else 1)
