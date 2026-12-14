import subprocess
import tempfile
import unittest
from pathlib import Path

BASE = Path(__file__).resolve().parents[1] / 'stacks/dooria'
SCRIPT = BASE / 'scripts/validar-base.sh'


class BaseDooria(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        self.repo = self.dir / 'clone local'
        self.repo.mkdir()
        self.git('init', '-q')
        (self.repo / 'src/db').mkdir(parents=True)
        for nome in ('Dockerfile', 'src/db/init.sql', 'package.json', 'server.ts'):
            (self.repo / nome).write_text('base\n')
        self.git('add', '.')
        self.git('-c', 'user.name=Teste', '-c', 'user.email=teste@example.invalid',
                 'commit', '-qm', 'base')
        self.pin = self.git('rev-parse', 'HEAD')[:12]
        self.script = self.dir / 'scripts/validar-base.sh'
        self.script.parent.mkdir()
        self.script.write_text(SCRIPT.read_text().replace('pin=68c155a', 'pin=' + self.pin))
        patches = self.dir / 'patches'
        patches.mkdir()
        for nome, antes, depois in [('0001-homelab-serve-spa-static.patch', 'base', 'spa'),
                                    ('0002-homelab-local-changes.patch', 'spa', 'final')]:
            (patches / nome).write_text('--- a/server.ts\n+++ b/server.ts\n@@ -1 +1 @@\n'
                                        f'-{antes}\n+{depois}\n')

    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.repo, text=True).strip()

    def _executar(self, *args, sucesso=True, script=None):
        r = subprocess.run(['bash', script or self.script, *args], text=True, capture_output=True)
        self.assertEqual(r.returncode == 0, sucesso, r.stderr)
        return r.stderr

    def test_clone(self):
        self._executar(self.repo)
        self.assertEqual(self.git('status', '--porcelain'), '')
        self.assertIn('server.ts', self._executar('--conferir', self.repo, sucesso=False))
        (self.repo / 'server.ts').write_text('final\n')
        self._executar('--conferir', self.repo)
        (self.repo / 'src/db/init.sql').unlink()
        self.assertIn('init.sql', self._executar('--conferir', self.repo, sucesso=False))

    def test_bundle(self):
        pacote = self.dir / 'base.bundle'
        self.git('bundle', 'create', pacote, 'HEAD')
        self._executar(pacote)
        self._executar('--conferir', pacote, sucesso=False)
        pacote.write_bytes(b'invalido')
        self._executar(pacote, sucesso=False)

    def test_tag_nao_substitui_commit(self):
        self.git('tag', '68c155a')
        self.assertIn('ausente ou ambígua', self._executar(self.repo, script=SCRIPT, sucesso=False))

    def test_formato_patches_reais(self):
        arquivos = sorted((BASE / 'patches').glob('000[12]-*.patch'))
        self.assertEqual(len(arquivos), 2)
        for patch in arquivos:
            self.assertTrue(self.git('apply', '--numstat', patch))
