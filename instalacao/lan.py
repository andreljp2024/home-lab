"""Restringe o entrypoint HTTPS da instalação nova à LAN e ao host."""
from pathlib import Path
import yaml
from gerar import gravar

raiz = Path('/opt/docker')
config = yaml.safe_load((raiz / 'stacks/traefik/traefik.yml').read_text())
config['entryPoints']['websecure']['http'] = {'middlewares': ['instalacao-lan@file']}
gravar(raiz / 'data/instalacao/traefik-lan.yml', yaml.safe_dump(config))
acl = {'http': {'middlewares': {'instalacao-lan': {'ipAllowList': {
    'sourceRange': ['192.168.18.0/24', '127.0.0.1/32', '172.18.0.1/32']}}}}}
gravar(raiz / 'configs/traefik/dynamic/instalacao-lan.yml', yaml.safe_dump(acl))
