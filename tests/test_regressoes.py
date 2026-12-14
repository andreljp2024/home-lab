import json
import sqlite3
import subprocess
import sys
import tarfile
import tempfile
import time
import unittest
from contextlib import closing
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MONITOR = (ROOT / 'monitoring/health-check.sh').read_text()


class Regressao(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)

    def test_backup_wal(self):
        src = self.dir / 'src'
        src.mkdir()
        dst = self.dir / 'dst'
        script = (ROOT / 'scripts/backup-homeassistant.sh').read_text()
        script = script.replace('/opt/docker/config/automation/homeassistant', str(src))
        script = script.replace('/opt/docker/backups/homeassistant', str(dst))
        for nome in ('configuration.yaml', 'home-assistant.log', 'outro.db'):
            (src / nome).touch()
        nome = 'home-assistant_v2.db'
        with closing(sqlite3.connect(src / nome)) as db:
            db.execute('PRAGMA journal_mode=WAL')
            db.execute('CREATE TABLE estados(id INTEGER)')
            db.execute('INSERT INTO estados VALUES (42)')
            db.commit()
            subprocess.run(['bash', '-c', script], check=True)
        arquivo, = dst.glob('*.tar.gz')
        self.assertEqual(arquivo.stat().st_mode & 0o777, 0o600)
        with tarfile.open(arquivo) as tar:
            self.assertCountEqual(tar.getnames(), ['.', './configuration.yaml', './' + nome])
            (self.dir / nome).write_bytes(tar.extractfile('./' + nome).read())
        with closing(sqlite3.connect(self.dir / nome)) as db:
            self.assertEqual(db.execute('SELECT * FROM estados').fetchall(), [(42,)])

    def test_publicacao(self):
        origem = self.dir / 'origem.db'
        with closing(sqlite3.connect(origem)) as db:
            db.executescript('CREATE TABLE t(x); INSERT INTO t VALUES(zeroblob(1100000)); DROP TABLE t;')
        for app in ('cloudreve', 'mikrodash'):
            script = (ROOT / f'scripts/{app}-db-snapshot.sh').read_text()
            codigo = script.split("<<'PY'\n", 1)[1].split('\nPY\n')[0]
            anterior = self.dir / (app + '.db')
            anterior.write_bytes(b'anterior')
            r = subprocess.run([sys.executable, '-c', codigo, origem, self.dir / app], capture_output=True)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn(b'sem tabelas', r.stderr)
            self.assertEqual(anterior.read_bytes(), b'anterior')

    def test_http(self):
        func = MONITOR[MONITOR.index('http_check()'):MONITOR.index('http_check traefik')]
        for codigo, rc, esperado in [('200',0,'OK'), ('302',0,'OK'), ('',0,'CRIT'),
                                     ('20',0,'CRIT'), ('200',28,'CRIT'), ('500',0,'CRIT')]:
            shell = 'TMP=/dev/null; cond(){ echo "$1"; }; curl(){ echo "$1CODE"; return RC; };\n'
            shell = shell.replace('$1CODE', codigo).replace('RC', str(rc))
            self.assertEqual(subprocess.check_output(['bash', '-c', shell + func +
                'http_check app app.local / 200302'], text=True).strip(), esperado)

    def test_coleta(self):
        codigo = MONITOR.split("status.json 2>/dev/null <<'PY'\n")[1].split('\nPY\n')[0]
        jail = dict(name='sshd', failed=1, banned=0, totalBanned=3)
        for idade, lista, ok in [(0,[jail],True), (91000,[jail],False), (0,[],False),
                                 (0,[dict(jail, banned=None)],False)]:
            dados = dict(collectedAt=int(time.time()*1000)-idade, jails=lista)
            arquivo = self.dir / 'status.json'
            arquivo.write_text(json.dumps(dados))
            self.assertEqual(subprocess.run([sys.executable, '-c', codigo, arquivo]).returncode == 0, ok)
