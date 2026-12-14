"""Confere as stacks em conjunto, sem iniciar containers."""
import json
import re
import subprocess
import sys
from pathlib import Path


def validar(stacks, monitor, arquivos):
    nomes = set()
    portas = {}
    for stack in stacks:
        for servico, dados in stack['services'].items():
            nome = dados.get('container_name')
            if not nome or nome in nomes:
                raise ValueError(f'Nome de container ausente ou repetido em {servico}')
            nomes.add(nome)
            for volume in dados.get('volumes', []):
                src = volume.get('source', '')
                if volume['type'] != 'bind' or not src.startswith((
                        '/opt/docker/stacks/', '/opt/docker/static/', '/opt/docker/configs/')):
                    continue
                caminho = src.removeprefix('/opt/docker/').rstrip('/')
                if caminho not in arquivos and not any(a.startswith(caminho + '/') for a in arquivos):
                    raise ValueError(f'{nome} requer montagem ausente no Git: {caminho}')
            for item in dados.get('ports', []):
                if not item.get('published'):
                    continue
                ip = item.get('host_ip') or '0.0.0.0'
                protocolo = item.get('protocol', 'tcp')
                faixa = str(item['published']).split('-')
                for porta in range(int(faixa[0]), int(faixa[-1]) + 1):
                    reservas = portas.setdefault((porta, protocolo), {})
                    for outro_ip, outro in reservas.items():
                        if ip == outro_ip or {ip, outro_ip} & {'0.0.0.0', '::'}:
                            raise ValueError(f'Conflito em {porta}/{protocolo} entre {outro} e {nome}')
                    reservas[ip] = nome
    lista = []
    for nivel in ('CRIT', 'WARN'):
        grupo = re.search(rf'^CONTAINERS_{nivel}="([^"]*)"$', monitor, re.M)
        if not grupo:
            raise ValueError(f'Grupo {nivel} ausente no monitoramento')
        lista.extend(grupo[1].split())
    if not nomes or len(lista) != len(set(lista)) or nomes != set(lista):
        raise ValueError(f'Inventário vazio, repetido ou divergente. Sem monitoramento: '
                         f'{sorted(nomes - set(lista))}. Sem Compose: {sorted(set(lista) - nomes)}')
    return len(nomes)


if __name__ == '__main__':
    arquivos = subprocess.check_output(['git', 'ls-files', '-z']).decode().split('\0')
    presentes = {a for a in arquivos if Path(a).is_file() and Path(a).stat().st_size}
    configs = list(Path(sys.argv[1]).glob('*.json'))
    total = validar((json.loads(p.read_text()) for p in configs),
                    Path('monitoring/health-check.sh').read_text(), presentes)
    print(f'OK — {len(configs)} stacks e {total} containers monitorados')
