"""Gera uma configuração inicial sem sobrescrever o estado do AdGuard Home."""
import argparse
import getpass
import ipaddress
import os
from pathlib import Path
import re
import tomllib

import bcrypt
import yaml

BASE = Path('/opt/docker/data')
IP = '192.168.18.254'


def registros(linhas):
    locais = {}
    for linha in linhas:
        campos = linha.partition('#')[0].split()
        if not campos:
            continue
        if len(campos) < 2:
            raise ValueError('Entrada incompleta em dns.hosts')
        ip = str(ipaddress.ip_address(campos[0]))
        for nome in campos[1:]:
            nome = nome.lower().rstrip('.')
            if nome == 'kiosk.home.arpa':
                raise ValueError('O quiosque deve permanecer exclusivo do host')
            if not re.fullmatch(r'[a-z0-9_-]+(?:\.[a-z0-9_-]+)*', nome):
                raise ValueError(f'Nome inválido em dns.hosts: {nome}')
            locais.setdefault(nome, set()).add(ip)
    for zona in ('home.arpa', 'homelab.local'):
        for nome in ('traefik', 'adguard'):
            chave = f'{nome}.{zona}'
            if locais.setdefault(chave, {IP}) != {IP}:
                raise ValueError(f'Conflito de endereço em {chave}')
    for nome in 'homelab ha nvr esphome home uptime portaria mikrodash nasnet drive'.split():
        locais.setdefault(nome + '.home.arpa', {IP})
    return [{'domain': nome, 'answer': ip, 'enabled': True}
            for nome, ips in sorted(locais.items()) for ip in sorted(ips)]


def configurar(linhas, senha):
    if not 12 <= len(senha) <= 72:
        raise ValueError('Use uma senha com 12 a 72 bytes')
    return {
        'schema_version': 35,
        'log': {'enabled': True, 'verbose': False},
        'http': {'address': '0.0.0.0:3000'},
        'users': [{'name': 'admin', 'password': bcrypt.hashpw(senha, bcrypt.gensalt()).decode()}],
        'dns': {'bind_hosts': ['0.0.0.0'], 'port': 53,
                'upstream_dns': ['94.140.14.14', '94.140.15.15', '1.1.1.1', '8.8.8.8'],
                'local_ptr_upstreams': ['192.168.18.1'], 'use_private_ptr_resolvers': True},
        'filtering': {'protection_enabled': True, 'filtering_enabled': True,
                      'rewrites_enabled': True, 'rewrites': registros(linhas)},
        'filters': [{'enabled': True, 'id': 1, 'name': 'AdGuard DNS filter',
                     'url': 'https://adguardteam.github.io/HostlistsRegistry/assets/filter_1.txt'}],
        'user_rules': ['||home.arpa^$dnsrewrite=NXDOMAIN;;',
                       '||homelab.local^$dnsrewrite=NXDOMAIN;;'],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    origem = parser.add_mutually_exclusive_group(required=True)
    origem.add_argument('--importar', type=Path)
    origem.add_argument('--novo', action='store_true')
    parser.add_argument('--destino', type=Path, default=BASE / 'adguardhome')
    args = parser.parse_args()
    linhas = []
    if args.importar:
        with args.importar.open('rb') as entrada:
            linhas = tomllib.load(entrada)['dns']['hosts']
        if not isinstance(linhas, list) or not linhas:
            parser.error('dns.hosts vazio ou inválido. Confira a origem.')
    os.umask(0o077)
    destino = args.destino / 'conf' / 'AdGuardHome.yaml'
    if destino.exists():
        parser.error('Configuração existente preservada.')
    senha = getpass.getpass('Nova senha de admin: ')
    if senha != getpass.getpass('Confirme a senha: '):
        parser.error('Senhas diferentes.')
    config = configurar(linhas, senha.encode())
    texto = yaml.safe_dump(config, sort_keys=False)
    destino.parent.mkdir(parents=True, exist_ok=True)
    (args.destino / 'work').mkdir(exist_ok=True)
    with destino.open('x') as arquivo:
        arquivo.write(texto)
    print(destino, len(config['filtering']['rewrites']), 'registros')


if __name__ == '__main__':
    main()
