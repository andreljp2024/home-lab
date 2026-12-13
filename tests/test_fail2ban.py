import json
from pathlib import Path
import runpy
import subprocess
import tempfile
import unittest

mod = runpy.run_path(str(Path(__file__).resolve().parents[1]/'scripts/coletar_fail2ban.py'))


class Coleta(unittest.TestCase):
    def test_parcial(self):
        def ler(nome=None):
            if nome is None:
                return 'Number of jail: 2\nJail list: sshd, asterisk'
            if nome == 'asterisk':
                raise subprocess.TimeoutExpired('status', 3)
            return 'Currently failed: 0\nCurrently banned: 2\nTotal banned: 4\nBanned IP list: 192.0.2.1'
        resultado = mod['coletar'](ler)
        self.assertIsNone(resultado[0]['banned'])
        self.assertEqual(resultado[1], dict(name='sshd',failed=0,banned=2,totalBanned=4))

    def test_sem_jails(self):
        self.assertEqual(mod['coletar'](lambda: 'Number of jail: 0\nJail list: '), [])

    def test_falha_apaga_dados_anteriores(self):
        with tempfile.TemporaryDirectory() as tmp:
            caminho = Path(tmp)/'status.json'
            caminho.write_text('anterior')
            self.assertFalse(mod['publicar'](caminho, lambda: 'indisponível'))
            self.assertIsNone(json.loads(caminho.read_text())['jails'])
            self.assertEqual(caminho.stat().st_mode & 0o777, 0o640)
