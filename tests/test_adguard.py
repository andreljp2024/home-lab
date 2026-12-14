import os
from pathlib import Path
import runpy
import secrets
import socket
import struct
import subprocess
import tempfile
import time
import unittest
import urllib.request

import yaml

pasta = Path(__file__).resolve().parents[1] / 'stacks/adguardhome'
agh = runpy.run_path(str(pasta / 'preparar.py'))


def consulta(porta, nome, tcp=False):
    pergunta = b''.join(bytes([len(s)]) + s.encode() for s in nome.split('.'))
    msg = struct.pack('!6H', 42, 256, 1, 0, 0, 0) + pergunta + b'\0\0\1\0\1'
    with socket.socket(type=socket.SOCK_STREAM if tcp else socket.SOCK_DGRAM) as s:
        s.settimeout(2)
        s.connect(('127.0.0.1', porta))
        s.sendall((struct.pack('!H', len(msg)) if tcp else b'') + msg)
        if tcp:
            tamanho, = struct.unpack('!H', s.recv(2, socket.MSG_WAITALL))
            return s.recv(tamanho, socket.MSG_WAITALL)
        return s.recv(4096)


class AdGuard(unittest.TestCase):
    def test_importacao(self):
        regras = agh['registros'](['192.168.18.12 Cam-12.home.arpa cam12 # teste',
                                   '192.168.18.12 cam12'])
        self.assertEqual(sum(r['answer'] == '192.168.18.12' for r in regras), 2)
        self.assertFalse(any('kiosk' in r['domain'] for r in regras))

    def test_conflitos(self):
        for linha in ['192.168.18.3 adguard.home.arpa', '127.0.0.1 kiosk.home.arpa', 'incompleto']:
            with self.assertRaises(ValueError):
                agh['registros']([linha])

    def test_importacao_desatualizada(self):
        config = agh['configurar']([], secrets.token_hex(16).encode())
        agh['conferir'](config, [])
        with self.assertRaisesRegex(ValueError, 'cam-12'):
            agh['conferir'](config, ['192.168.18.12 cam-12.home.arpa'])

    def test_conta_ausente(self):
        config = agh['configurar']([], secrets.token_hex(16).encode())
        config['users'] = []
        with self.assertRaisesRegex(ValueError, 'conta'):
            agh['conferir'](config, [])

    def test_portas(self):
        compose = yaml.safe_load((pasta / 'docker-compose.yml').read_text())
        servico = compose['services']['adguardhome']
        self.assertEqual(set(servico['ports']), {f'{ip}:53:53/{proto}'
                         for ip in ['127.0.0.1', '192.168.18.254'] for proto in ['tcp', 'udp']})
        self.assertIn('@sha256:', servico['image'])

    @unittest.skipUnless(os.getenv('AGH_BIN'), 'Defina AGH_BIN para integração')
    def test_dns_real(self):
        binario = Path(os.environ['AGH_BIN']).resolve()
        config = agh['configurar'](['192.168.18.12 cam-12.home.arpa'], secrets.token_hex(16).encode())
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp) / 'AdGuardHome.yaml'
            caminho.write_text(yaml.safe_dump(config))
            cmd = [str(binario), '-c', str(caminho), '-w', tmp, '--no-check-update']
            subprocess.run(cmd + ['--check-config'], check=True)
            with socket.socket() as dns, socket.socket() as web:
                dns.bind(('127.0.0.1', 0))
                web.bind(('127.0.0.1', 0))
                porta = dns.getsockname()[1]
                http = '127.0.0.1:' + str(web.getsockname()[1])
            config['http']['address'] = http
            config['dns'].update(bind_hosts=['127.0.0.1'], port=porta, upstream_dns=['127.0.0.1:1'])
            config['filters'] = []
            caminho.write_text(yaml.safe_dump(config))
            proc = subprocess.Popen(cmd, stderr=subprocess.DEVNULL)
            try:
                for _ in range(50):
                    try:
                        with urllib.request.urlopen('http://' + http + '/', timeout=1) as r:
                            self.assertIn('login', r.url)
                        break
                    except OSError:
                        time.sleep(.1)
                else:
                    self.fail('Painel indisponível')
                for tcp in [False, True]:
                    for nome, ip in [('adguard.home.arpa', '192.168.18.254'),
                                     ('cam-12.home.arpa', '192.168.18.12'),
                                     ('print.home.arpa', '192.168.18.254'),
                                     ('scanner.home.arpa', '192.168.18.254'),
                                     ('traefik.homelab.local', '192.168.18.254')]:
                        resposta = consulta(porta, nome, tcp)
                        self.assertEqual(resposta[3] & 15, 0, nome)
                        self.assertIn(socket.inet_aton(ip), resposta)
                    self.assertEqual(consulta(porta, 'kiosk.home.arpa', tcp)[3] & 15, 3)
            finally:
                proc.terminate()
                proc.wait(timeout=5)

class Migracao(unittest.TestCase):
    def simular(self, falha, acao='--ativar'):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            alvo = base / 'migrar.sh'
            texto = (pasta / 'migrar.sh').read_text().replace('/run/lock/', './')
            alvo.write_text(texto.replace('/opt/docker/data/adguardhome/conf/AdGuardHome.yaml', str(alvo)))
            for nome, corpo in {
                'python3': '[[ $FALHA != registros ]]',
                'docker': '''echo "$*" >> chamadas
case "$*" in
  "stop pihole") touch troca ;;
  "start pihole") rm -f troca ;;
  "inspect -f "*State.Status*) if [[ $FALHA == ativo ]]; then echo running; else echo exited; fi ;;
  "inspect -f "*Id*) echo local ;;
  "inspect -f "*) echo true ;;
  "compose ps "*) if [[ $FALHA != externo ]]; then echo local; fi ;;
  "inspect adguardhome") [[ $FALHA =~ ^(retomar|ativo|externo)$ ]] || exit 1 ;;
  "compose pull adguardhome") if [[ $FALHA == pull ]]; then exit 1; fi ;;
esac''',
                'dig': 'if [[ $FALHA == anterior || ( -f troca && $FALHA == dns ) ]]; then exit 1; fi; echo 192.168.18.254',
                'curl': '[[ $FALHA != painel ]]',
            }.items():
                comando = base / nome
                comando.write_text('#!/bin/bash\n' + corpo + '\n')
                comando.chmod(0o700)
            proc = subprocess.run(['bash', str(alvo), acao], capture_output=True,
                                  env={'PATH': tmp + ':/usr/bin:/bin', 'FALHA': falha})
            if falha in ('dns', 'painel'):
                self.assertIn(b'voltou a resolver', proc.stderr)
            return proc.returncode, (base / 'chamadas').read_text().splitlines()

    def test_sem_parada(self):
        codigo, chamadas = self.simular('', '--conferir')
        self.assertEqual(codigo, 0)
        self.assertNotIn('stop pihole', chamadas)
        for falha in ('registros', 'anterior'):
            codigo, chamadas = self.simular(falha)
            self.assertNotEqual(codigo, 0)
            self.assertNotIn('stop pihole', chamadas)

    def test_preparacao(self):
        codigo, chamadas = self.simular('pull')
        self.assertNotEqual(codigo, 0)
        self.assertNotIn('stop pihole', chamadas)

    def test_reversao(self):
        for falha in ['dns', 'painel']:
            codigo, chamadas = self.simular(falha)
            self.assertNotEqual(codigo, 0)
            self.assertEqual(chamadas[-2:], ['compose stop adguardhome', 'start pihole'])

    def test_sucesso(self):
        codigo, chamadas = self.simular('')
        self.assertEqual(codigo, 0)
        self.assertIn('stop pihole', chamadas)
        self.assertNotIn('start pihole', chamadas)

    def test_retomada(self):
        codigo, chamadas = self.simular('retomar')
        self.assertEqual(codigo, 0)
        self.assertIn('stop pihole', chamadas)
        for caso in ('ativo', 'externo'):
            codigo, chamadas = self.simular(caso)
            self.assertNotEqual(codigo, 0)
            self.assertNotIn('stop pihole', chamadas)
