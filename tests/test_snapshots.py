import sqlite3
from contextlib import closing
import runpy
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

modulo = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'scripts/verificar-snapshots.py'))


class Snapshots(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.raiz = Path(tmp.name)
        self.agora = int(datetime.now().timestamp()) + 2
        data = datetime.fromtimestamp(self.agora).strftime('%Y%m%d-%H%M%S')
        for banco, (ext, assinatura) in modulo['FORMATOS'].items():
            pasta = self.raiz / banco
            pasta.mkdir()
            arquivo = pasta / f'{banco}-{data}.{ext}'
            if ext == 'db':
                with closing(sqlite3.connect(arquivo)) as db:
                    db.execute('CREATE TABLE dados(id INTEGER)')
            else:
                arquivo.write_bytes(assinatura + bytes(4096))
            (self.raiz / f'{banco}-db-snapshot-last').write_text(str(self.agora))

    def falhas(self, delta=0):
        return modulo['validar_todos'](self.raiz, self.raiz, self.agora + delta)

    def test_sem_tabelas(self):
        for nome in ('cloudreve', 'mikrodash'):
            with closing(sqlite3.connect(next(self.raiz.glob(nome + '/*.db')))) as db:
                db.execute('DROP TABLE dados')
        self.assertEqual(len(self.falhas()), 2)

    def test_limite(self):
        self.assertEqual(self.falhas(93600), [])
        self.assertEqual(len(self.falhas(93601)), 3)

    def test_futuro(self):
        self.assertEqual(len(self.falhas(-1)), 3)

    def test_arquivo_ausente(self):
        next(self.raiz.glob('dooria/*.dump')).unlink()
        self.assertEqual(len(self.falhas()), 1)

    def test_formato(self):
        next(self.raiz.glob('cloudreve/*.db')).write_bytes(bytes(4096))
        self.assertEqual(len(self.falhas()), 1)

    def test_marca_invalida(self):
        (self.raiz / 'mikrodash-db-snapshot-last').write_text('erro')
        self.assertEqual(len(self.falhas()), 1)


class FluxoRestic(unittest.TestCase):
    def executar(self, parcial):
        import subprocess
        script = (Path(__file__).resolve().parents[1] / 'scripts/backup-restic.sh').read_text()
        trecho = script[script.index('PARCIAL=0'):]
        with tempfile.TemporaryDirectory() as tmp:
            # Nenhuma chamada ao Restic real. Os comandos só registram sua ordem.
            preparo = """
set -eu
LOG=log STAMP=marca RESTIC_TAG=teste RET_DAILY=7 RET_WEEKLY=4 RET_MONTHLY=3
RESTIC_SOURCES=(teste)
RESTIC_EXCLUDES=()
LOG_MSG() { :; }
ERRO() { :; }
restic() { echo "$1" >> chamadas; }
python3() { return "$1_STATUS"; }
""".replace('$1_STATUS', str(int(parcial)))
            contador = Path(tmp) / "marca-parciais"
            contador.write_text("1")
            resultado = subprocess.run(['bash', '-c', preparo + trecho], cwd=tmp)
            if parcial:
                self.assertEqual(contador.read_text().strip(), "2")
            else:
                self.assertFalse(contador.exists())
            return (resultado.returncode, (Path(tmp)/'chamadas').read_text().split(),
                    (Path(tmp)/'marca').exists())

    def test_parcial(self):
        self.assertEqual(self.executar(True), (1, ['backup', 'check'], False))

    def test_completo(self):
        self.assertEqual(self.executar(False), (0, ['backup', 'check', 'forget', 'snapshots'], True))
