import os
from pathlib import Path
import runpy
import tempfile
import unittest
import yaml

ROOT = Path(__file__).resolve().parents[1]
gerar = runpy.run_path(str(ROOT / 'instalacao/gerar.py'))['gerar']


class Instalacao(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        anterior = os.umask(0o077)
        self.addCleanup(os.umask, anterior)

    def test_retomada(self):
        gerar(self.root)
        def arquivos():
            return {f.relative_to(self.root): f.read_bytes()
                    for f in self.root.rglob('*') if f.is_file()}
        inicial = arquivos()
        gerar(self.root)
        self.assertEqual(inicial, arquivos())
        credenciais = list((self.root / 'secrets/inicial').glob('*.txt'))
        self.assertEqual(len({f.read_bytes() for f in credenciais}), 4)
        for f in credenciais:
            self.assertEqual(f.stat().st_mode & 0o777, 0o600)
        dns = yaml.safe_load((self.root / 'data/adguardhome/conf/AdGuardHome.yaml').read_text())
        self.assertIn('192.168.18.0/24', dns['dns']['allowed_clients'])
        self.assertNotIn('0.0.0.0/0', dns['dns']['allowed_clients'])

    def test_tls_incompleto(self):
        chave = self.root / 'certs/local/home.arpa.key'
        chave.parent.mkdir(parents=True)
        chave.write_text('anterior')
        with self.assertRaises(ValueError):
            gerar(self.root)
        self.assertEqual(chave.read_text(), 'anterior')

    def test_credencial_divergente(self):
        gerar(self.root)
        senha = self.root / 'secrets/inicial/homepage.txt'
        senha.write_text('outra')
        with self.assertRaises(ValueError):
            gerar(self.root)
        self.assertEqual(senha.read_text(), 'outra')
