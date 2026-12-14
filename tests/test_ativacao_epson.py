"""Exercita o instalador sem tocar no host, USB, serviços ou Docker."""
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

EPSON = Path(__file__).resolve().parents[1] / 'stacks/epson'


class Ativacao(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.raiz = Path(tmp.name)
        for d in ('etc/cups', 'etc/default', 'etc/airsane', 'var/backups', 'run/lock', 'bin'):
            (self.raiz / d).mkdir(parents=True)
        self.pasta = self.raiz / 'opt/docker/stacks/epson'
        shutil.copytree(EPSON, self.pasta)
        self.originais = ['etc/cups/cupsd.conf', 'etc/default/airsane', 'etc/airsane/access.conf']
        for f in self.originais:
            (self.raiz / f).write_text('anterior')
        script = (EPSON / 'ativar.sh').read_text().replace('$EUID', '0')
        for prefixo in ('/etc/', '/opt/', '/var/', '/run/'):
            script = script.replace(prefixo, str(self.raiz) + prefixo)
        self.script = self.pasta / 'ativar.sh'
        self.script.write_text(script.replace('-o root -g lp', ''))
        (self.pasta / 'preparar-cups.py').write_text('print("novo")')
        (self.pasta / 'fila.sh').write_text('echo "$1" >> log\n[[ "$1:$FALHA" != --aplicar:fila ]]')
        for nome in ('docker', 'ip', 'systemctl', 'lpstat', 'cupsd', 'curl', 'sleep'):
            arq = self.raiz / 'bin' / nome
            arq.write_text("""#!/bin/bash
echo "${0##*/} $*" >> log
case "${0##*/} $*" in
  'ip '*) echo 192.168.18.254/24 ;;
  'lpstat '*) exit 1 ;;
  'systemctl show -p ActiveState'*) echo inactive ;;
  'systemctl show -p UnitFileState'*) echo disabled ;;
  'systemctl restart cups') [[ $FALHA != cups || $(cat "$RAIZ/etc/cups/cupsd.conf") == anterior ]] ;;
  'docker network'*) echo 172.18.0.0/16 ;;
  'docker ps '*) if [[ $FALHA == existente ]]; then echo scanservjs; fi ;;
  'docker compose up '*) [[ $FALHA != painel ]] ;;
  'docker compose exec '*) echo airscan:epson-L3110 ;;
  'curl '*) [[ $FALHA != scanner ]] && echo L3110 ;;
esac
""")
            arq.chmod(0o700)

    def executar(self, falha):
        env = dict(os.environ, FALHA=falha, RAIZ=str(self.raiz),
                   PATH=str(self.raiz / 'bin') + ':/usr/bin:/bin')
        r = subprocess.run(['bash', self.script, '--aplicar'], env=env,
                           capture_output=True, text=True, timeout=10)
        self.assertEqual(r.returncode == 0, not falha, r.stderr)
        if falha:
            for f in self.originais:
                self.assertEqual((self.raiz / f).read_text(), 'anterior')
        return (self.pasta / 'log').read_text()

    def test_existente(self):
        log = self.executar('existente')
        self.assertNotIn('systemctl enable', log)
        self.assertNotIn('compose rm', log)

    def test_scanner(self):
        log = self.executar('scanner')
        self.assertIn('disable --now', log)
        self.assertNotIn('compose up', log)
        self.assertNotIn('restart cups', log)

    def test_painel(self):
        log = self.executar('painel')
        self.assertIn('compose rm -sf scanservjs', log)
        self.assertNotIn('restart cups', log)

    def test_cups(self):
        log = self.executar('cups')
        self.assertEqual(log.count('restart cups'), 2)
        self.assertNotIn('--aplicar', log)

    def test_fila(self):
        log = self.executar('fila')
        self.assertIn('disable --now', log)
        self.assertIn('compose rm -sf scanservjs', log)

    def test_sucesso(self):
        log = self.executar('')
        self.assertLess(log.index('compose exec'), log.index('restart cups'))
        self.assertIn('--aplicar', log)
        self.assertNotIn('disable --now', log)
