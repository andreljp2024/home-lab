import unittest

from inventario_compose import validar


class Inventario(unittest.TestCase):
    def setUp(self):
        self.monitor = 'CONTAINERS_CRIT="web"\nCONTAINERS_WARN="dns"'
        self.web = dict(container_name='web', ports=[dict(published='8000-8010')])
        self.dns = dict(container_name='dns', ports=[dict(published='8010', protocol='udp')])
        self.stacks = [dict(services=dict(web=self.web)), dict(services=dict(dns=self.dns))]

    def test_protocolos_e_ips_distintos(self):
        self.assertEqual(validar(self.stacks, self.monitor, set()), 2)
        self.web['ports'][0]['host_ip'] = '127.0.0.1'
        self.dns['ports'] = [dict(published='8010', host_ip='192.168.18.254')]
        self.assertEqual(validar(self.stacks, self.monitor, set()), 2)

    def test_conflito_na_faixa(self):
        self.dns['ports'] = [dict(published='8010', host_ip='127.0.0.1')]
        with self.assertRaisesRegex(ValueError, '8010/tcp'):
            validar(self.stacks, self.monitor, set())

    def test_montagem(self):
        self.web['volumes'] = [dict(type='bind', source='/opt/docker/static/painel')]
        with self.assertRaisesRegex(ValueError, 'montagem ausente'):
            validar(self.stacks, self.monitor, {'static/painel2/index.html'})
        self.assertEqual(validar(self.stacks, self.monitor, {'static/painel/index.html'}), 2)

    def test_inventario(self):
        with self.assertRaisesRegex(ValueError, 'Sem monitoramento'):
            validar(self.stacks, self.monitor.replace('dns', 'antigo'), set())
        self.dns['container_name'] = 'web'
        with self.assertRaisesRegex(ValueError, 'repetido'):
            validar(self.stacks, self.monitor, set())

    def test_lista_vazia(self):
        with self.assertRaises(ValueError):
            validar([], self.monitor, set())
