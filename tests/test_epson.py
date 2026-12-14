from pathlib import Path
import os
import runpy
import subprocess
import tempfile
import unittest

import yaml

PASTA = Path(__file__).resolve().parents[1] / 'stacks/epson'
gerar = runpy.run_path(str(PASTA / 'preparar-cups.py'))['gerar']
BASE = """Listen localhost:631
Listen /run/cups/cups.sock
Browsing No
<Location />
  Order allow,deny
</Location>
<Location /admin>
  AuthType Default
  Require user @SYSTEM
  Order allow,deny
</Location>
"""


class Epson(unittest.TestCase):
    def test_config(self):
        saida = gerar(BASE)
        self.assertIn('Browsing Yes', saida)
        self.assertIn('Require user @SYSTEM', saida)
        self.assertIn('<Location /printers/Epson_L3110>', saida)
        self.assertEqual(saida.count('Allow from 192.168.18.0/24'), 1)
        for extra in ('Port 631', 'Listen *:631', 'Allow @LOCAL', 'ServerAlias *'):
            with self.assertRaises(ValueError):
                gerar(BASE + extra)
        with self.assertRaises(ValueError):
            gerar(saida)

    def test_isolamento(self):
        web = yaml.safe_load((PASTA / 'compose.yaml').read_text())['services']['scanservjs']
        self.assertFalse(set(web) & {'ports', 'devices', 'privileged', 'network_mode'})
        self.assertIn('@sha256:', web['image'])
        self.assertIn('homepage-auth@file', web['labels']['traefik.http.routers.scanner.middlewares'])
        self.assertNotIn('allow local on *', (PASTA / 'access.conf').read_text())

    def test_fila(self):
        with tempfile.TemporaryDirectory() as pasta:
            raiz = Path(pasta)
            for nome, codigo in {
                'lsusb': 'exit 0',
                'lpinfo': '''if [ "$1" = -v ]; then
echo 'direct usb://EPSON/L3110%20Series?serial=teste'
else
echo 'escpr:0/cups/model/Epson-L3110_Series-epson-escpr-en.ppd Epson'
fi''',
                'runuser': 'echo "epson2:libusb:001:002 EPSON L3110 Series"',
                'lpstat': 'if [ "$1" = -r ]; then echo "scheduler is running"; else test -f criada; fi',
                'lpadmin': 'echo "$@" >> criada'
            }.items():
                arq = raiz / nome
                arq.write_text('#!/bin/sh\n' + codigo + '\n')
                arq.chmod(0o700)
            def rodar(*args):
                return subprocess.run(['bash', PASTA / 'fila.sh', *args], cwd=raiz,
                    env=dict(os.environ, PATH=pasta + ':' + os.environ['PATH']), capture_output=True)
            self.assertEqual(rodar().returncode, 0)
            fila = raiz / 'criada'
            self.assertFalse(fila.exists())
            self.assertEqual(rodar('--aplicar').returncode, 0)
            self.assertIn('printer-is-shared=true', fila.read_text())
            self.assertNotEqual(rodar('--aplicar').returncode, 0)
            self.assertEqual(len(fila.read_text().splitlines()), 1)
            (raiz / 'lsusb').write_text('#!/bin/sh\nexit 1\n')
            self.assertNotEqual(rodar().returncode, 0)
