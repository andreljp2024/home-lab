"""Testa a orquestração do diagnóstico sem requerer Debian ou root."""
from pathlib import Path
import subprocess
import tempfile
import unittest


class Diagnostico(unittest.TestCase):
    def executar(self, modo, codigo='401', falha=''):
        texto = (Path(__file__).resolve().parents[1]/'scripts/verificar-painel.sh').read_text()
        with tempfile.TemporaryDirectory() as tmp:
            inicio = '''
id() { echo 0; }
env() { :; }
node() { :; }
getent() { :; }
systemd-analyze() { :; }
systemctl() { [[ "$*" != *"$INATIVO"* ]]; }
curl() { echo "$CODIGO"; }
timeout() { cat >/dev/null; }
python_simulado() { if [[ $1 == - ]]; then cat >/dev/null; fi; }
'''
            base = Path(tmp)/'static/fail2ban'
            base.mkdir(parents=True)
            for nome in ['index.html','painel.js','painel.css']:
                (base/nome).write_text('teste')
            script = texto.replace('cd /opt/docker || exit 1', inicio).replace('/usr/bin/python3','python_simulado')
            return subprocess.run(['bash','-c',script,'teste',modo], cwd=tmp,
                                  env={'CODIGO':codigo, 'INATIVO':falha or 'nenhum'},
                                  capture_output=True, text=True)

    def test_antes_e_depois(self):
        for modo in ['--antes','--depois']:
            self.assertEqual(self.executar(modo).returncode, 0)

    def test_servico_parado(self):
        self.assertNotEqual(self.executar('--depois', falha='homelab-gateway').returncode, 0)

    def test_api_sem_login(self):
        self.assertNotEqual(self.executar('--depois', codigo='200').returncode, 0)
