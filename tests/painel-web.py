"""Ensaio local do painel. Não consulta o serviço do host."""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import time

from playwright.sync_api import sync_playwright, expect


def testar(pagina, url, arquivo, senha):
    def publicar(jails, idade=0):
        arquivo.write_text(json.dumps({'collectedAt': int(time.time()*1000)-idade, 'jails': jails}))

    def entrar(usuario, chave):
        pagina.fill('#user', usuario)
        pagina.fill('#pass', chave)
        pagina.click('form button')

    def atualizar(estado):
        pagina.click('#refresh')
        expect(pagina.locator('#status')).to_have_text(estado)

    pagina.goto(url)
    entrar('operator', senha+'x')
    expect(pagina.locator('#error')).to_contain_text('administração')
    entrar('admin', senha)
    expect(pagina.locator('#status')).to_have_text('Indisponível')
    publicar([])
    atualizar('Sem jails')
    jails = [dict(name='sshd', failed=2, banned=0, totalBanned=5),
             dict(name='asterisk', failed=1, banned=None, totalBanned=4)]
    publicar(jails)
    atualizar('Coleta parcial')
    expect(pagina.locator('#active')).to_have_text('—')
    jails[1]['banned'] = 3
    publicar(jails)
    atualizar('Ativo')
    expect(pagina.locator('#active')).to_have_text('3')
    expect(pagina.locator('#failed')).to_have_text('3')
    for largura in (1280, 768, 390):
        pagina.set_viewport_size({'width': largura, 'height': 820})
        assert pagina.evaluate('document.documentElement.scrollWidth <= innerWidth')
    pagina.fill('#search', 'SSH')
    expect(pagina.locator('.line:not(.head)')).to_have_count(1)
    pagina.fill('#search', 'inexistente')
    expect(pagina.locator('#empty')).to_contain_text('Nenhum serviço')
    pagina.fill('#search', '')
    publicar(jails, 91000)
    atualizar('Indisponível')
    expect(pagina.locator('#rows .line')).to_have_count(0)
    pagina.click('#exit')
    expect(pagina.locator('#login')).to_be_visible()


with tempfile.TemporaryDirectory() as pasta:
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        porta = sock.getsockname()[1]
    senha = secrets.token_hex(20)
    arquivo = Path(pasta)/'status.json'
    env = dict(os.environ, HOST='127.0.0.1', PORT=str(porta), FAIL2BAN_STATUS_FILE=str(arquivo),
               GATEWAY_ADMIN_PASSWORD=senha, GATEWAY_OPERATOR_PASSWORD=senha+'x')
    servidor = subprocess.Popen(['node', 'server.js'], cwd=Path(__file__).resolve().parents[1], env=env)
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
            testar(browser.new_page(), f'http://127.0.0.1:{porta}/fail2ban/', arquivo, senha)
            browser.close()
            print('OK: login, perfis, dados parciais, estados, busca, layout, expiração e saída.')
    finally:
        servidor.terminate()
        servidor.wait(timeout=5)
