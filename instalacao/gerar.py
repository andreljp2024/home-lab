"""Inicialização local. Nunca imprime credenciais e não substitui arquivos existentes."""
import os
from pathlib import Path
import runpy
import secrets
import subprocess
import tempfile

import bcrypt
import yaml


def gravar(caminho, dados, modo=0o600):
    caminho.parent.mkdir(parents=True, exist_ok=True)
    if caminho.is_symlink():
        raise ValueError(f'Link inesperado em {caminho}')
    if caminho.exists():
        if not caminho.is_file() or not caminho.stat().st_size:
            raise ValueError(f'Arquivo incompleto em {caminho}')
        return
    with tempfile.NamedTemporaryFile(dir=caminho.parent, delete=False) as f:
        tmp = Path(f.name)
        try:
            f.write(dados.encode())
            f.flush()
            os.fchmod(f.fileno(), modo)
            os.link(tmp, caminho)
        finally:
            tmp.unlink(missing_ok=True)


def gerar(raiz):
    privado = raiz / 'secrets/inicial'
    privado.mkdir(parents=True, exist_ok=True, mode=0o700)
    def senha(nome):
        arq = privado / (nome + '.txt')
        gravar(arq, secrets.token_urlsafe(24) + '\n')
        if arq.stat().st_mode & 0o077:
            raise ValueError(f'Verifique permissões em {arq}')
        return arq.read_text().strip()

    for pasta in ('data/traefik', 'logs/traefik', 'data/adguardhome/work',
                  'data/management/uptime-kuma', 'data/cloudreve', 'data/automation/esphome',
                  'data/automation/homeassistant', 'backups/homeassistant', 'certs/local'):
        (raiz / pasta).mkdir(parents=True, exist_ok=True)

    for nome in ('homepage', 'traefik', 'esphome'):
        destino = raiz / f'configs/traefik/dynamic/{nome}-auth.htpasswd'
        chave = senha(nome)
        if not destino.exists():
            resumo = bcrypt.hashpw(chave.encode(), bcrypt.gensalt(prefix=b'2a'))
            gravar(destino, 'admin:' + resumo.decode() + '\n')
        if destino.is_symlink() or not bcrypt.checkpw(chave.encode(), destino.read_bytes().strip().split(b':', 1)[1]):
            raise ValueError(f'Credencial divergente para {nome}')

    tls = raiz / 'certs/local'
    chave, cert = tls / 'home.arpa.key', tls / 'home.arpa.crt'
    if chave.is_symlink() or cert.is_symlink() or chave.exists() != cert.exists():
        raise ValueError('Par TLS incompleto ou inválido. Preserve o original e revise.')
    if not chave.exists():
        with tempfile.TemporaryDirectory(dir=tls) as d:
            subprocess.run(['openssl', 'req', '-x509', '-newkey', 'rsa:3072', '-nodes',
                            '-days', '365', '-subj', '/CN=home.home.arpa', '-addext',
                            'subjectAltName=DNS:*.home.arpa,DNS:*.homelab.local',
                            '-keyout', d + '/key', '-out', d + '/crt'],
                           check=True, stderr=subprocess.PIPE)
            gravar(chave, Path(d, 'key').read_text())
            gravar(cert, Path(d, 'crt').read_text(), 0o644)
    subprocess.run(['openssl', 'x509', '-in', cert, '-checkend', '0', '-noout'], check=True)
    if subprocess.check_output(['openssl', 'pkey', '-in', chave, '-pubout']) != subprocess.check_output(
            ['openssl', 'x509', '-in', cert, '-pubkey', '-noout']):
        raise ValueError('Certificado e chave divergentes')

    agh = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'stacks/adguardhome/preparar.py'))
    destino = raiz / 'data/adguardhome/conf/AdGuardHome.yaml'
    if not destino.exists():
        dados = agh['configurar']([], senha('adguard').encode())
        dados['dns']['allowed_clients'] = ['127.0.0.1', '192.168.18.0/24', '172.18.0.0/16']
        gravar(destino, yaml.safe_dump(dados, sort_keys=False))
    agh['conferir'](yaml.safe_load(destino.read_text()), [])
    gravar(raiz / 'secrets/esphome/dashboard.env', '# Autenticação no Traefik\n')
    gravar(raiz / 'secrets/gateway.env', 'HOST=127.0.0.1\nPORT=3000\nGATEWAY_ADMIN_PASSWORD='
           + secrets.token_urlsafe(32) + '\n')


if __name__ == '__main__':
    os.umask(0o077)
    gerar(Path('/opt/docker'))
