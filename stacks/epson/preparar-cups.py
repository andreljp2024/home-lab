"""Gera uma proposta para um cupsd.conf local sem aplicar alterações."""
import re
import sys
from pathlib import Path

IP = '192.168.18.254'
FILA = 'Epson_L3110'


def gerar(base):
    if not re.search(r'(?im)^\s*Listen\s+localhost:631\s*$', base):
        raise ValueError('Esperado Listen localhost:631 do CUPS Debian')
    for linha in base.splitlines():
        campos = linha.split('#')[0].split()
        if not campos:
            continue
        chave = campos[0].lower()
        if chave in ('port', 'include', 'serveralias') or (
            chave == 'listen' and campos[1] != 'localhost:631' and not campos[1].startswith('/')
        ):
            raise ValueError('Revise manualmente as interfaces e aliases existentes')
        if chave in ('allow', 'deny', 'require') and 'all' in linha.lower() and chave != 'deny':
            raise ValueError('Revise as permissões existentes')
    for rota in ('/', '/admin'):
        bloco = re.search(r'(?is)<Location\s+' + re.escape(rota) + r'\s*>(.*?)</Location>', base)
        if not bloco or not re.search(r'(?im)^\s*Order\s+allow,deny\s*$', bloco[1]):
            raise ValueError('Política local inesperada em ' + rota)
    if re.search(r'(?im)^\s*(?:Allow\s|<Location\s+/printers)', base):
        raise ValueError('ACL personalizada. Revise o CUPS manualmente')
    base = re.sub(r'(?im)^Browsing[ \t]+\S+', 'Browsing Yes', base)
    return base.rstrip() + f"""

# Home Lab — somente a fila da L3110 aceita clientes da LAN.
Listen {IP}:631
ServerAlias print.home.arpa
<Location /printers/{FILA}>
  Order allow,deny
  Allow from 192.168.18.0/24
</Location>
"""


if __name__ == '__main__':
    print(gerar(Path(sys.argv[1]).read_text()), end='')
