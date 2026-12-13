import os
from pathlib import Path
import sqlite3
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]


class Snapshot(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name)
        self.arquivo = self.base / 'original.db'
        self.marca = self.base / 'marca'
        self.marca.write_text('123')
        self.anterior = self.base / 'lightnvr-20200101-000001.db'
        self.db = sqlite3.connect(self.arquivo)
        self.addCleanup(self.db.close)
        self.db.executescript("""
            PRAGMA journal_mode=WAL;
            CREATE TABLE streams(name TEXT,url TEXT);
            INSERT INTO streams VALUES ('cam1','local');
            CREATE TABLE recordings(dados BLOB);
            INSERT INTO recordings VALUES (zeroblob(1500000));
        """)
        with sqlite3.connect(self.anterior) as copia:
            self.db.backup(copia)
        copia.close()

    def executar(self, minimo=1):
        if self.db is not None:
            self.db.commit()
        env = dict(os.environ, LNS_DB=str(self.arquivo), LNS_SNAP_DIR=str(self.base),
                   LNS_LOG=str(self.base/'log'), LNS_LOCK=str(self.base/'lock'),
                   LNS_STAMP=str(self.marca), LNS_MIN_STREAMS=str(minimo), LNS_RET='1')
        # Apenas o teste de UID é simulado. Todos os caminhos ficam no diretório temporário.
        return subprocess.run(['bash', '-c', 'id() { echo 0; }; source "$0"',
                               str(ROOT/'scripts/lightnvr-db-snapshot.sh')],
                              env=env, capture_output=True, timeout=15)

    def rejeitar(self, minimo=1):
        anterior = self.anterior.read_bytes()
        resultado = self.executar(minimo)
        self.assertNotEqual(resultado.returncode, 0)
        self.assertEqual(self.marca.read_text(), '123')
        self.assertEqual(list(self.base.glob('lightnvr-*.db')), [self.anterior])
        self.assertEqual(self.anterior.read_bytes(), anterior)
        self.assertFalse(list(self.base.glob('*.tmp')))

    def test_sem_tabelas(self):
        self.db.executescript('DROP TABLE recordings; DROP TABLE streams;')
        self.rejeitar()
        self.assertIn('Esquema incompleto', (self.base/'log').read_text())

    def test_sem_camera(self):
        self.db.execute("UPDATE streams SET url=' '")
        self.rejeitar()

    def test_minimo(self):
        self.rejeitar(2)

    def test_corrompido(self):
        self.db.close()
        self.db = None
        self.arquivo.write_bytes(b'invalido'*200000)
        self.rejeitar()

    def test_restauracao_wal(self):
        self.db.execute("INSERT INTO streams VALUES ('cam2','local')")
        resultado = self.executar(2)
        self.assertEqual(resultado.returncode, 0, resultado.stderr)
        self.assertFalse(self.anterior.exists())
        self.assertNotEqual(self.marca.read_text(), '123')
        novo = next(self.base.glob('lightnvr-*.db'))
        self.assertEqual(novo.stat().st_mode & 0o777, 0o600)
        restaurado = self.base/'restaurado.db'
        restaurado.write_bytes(novo.read_bytes())
        db = sqlite3.connect(restaurado)
        self.addCleanup(db.close)
        self.assertEqual(db.execute('PRAGMA integrity_check').fetchone(), ('ok',))
        self.assertEqual(db.execute('SELECT count(*) FROM streams').fetchone(), (2,))


class Montagem(unittest.TestCase):
    def test_uuid_da_montagem(self):
        for uuid, retorno in [('ABC', 0), ('outro', 1), ('', 1)]:
            cmd = """
            source monitoring/lib.sh
            findmnt() {
              [[ "$*" == "-rn -o UUID --mountpoint /teste" ]] || return 1
              echo "$1_UUID"
            }
            NVR_PATH=/teste NVR_UUID=abc nvr_by_uuid
            """.replace('$1_UUID', uuid)
            self.assertEqual(subprocess.run(['bash','-c',cmd], cwd=ROOT).returncode, retorno)
