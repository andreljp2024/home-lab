#!/bin/bash
# =========================================================================
# Firewall do homelab (Etapa 16) — nftables via iptables/ip6tables
#
# Compatibilidade com Docker:
#   - Docker usa iptables (backend nf_tables). Trafego EXTERNO para portas
#     publicadas e DNAT-ado em PREROUTING e passa por FORWARD/DOCKER-USER.
#     Por isso a restricao de porta publicada e feita em DOCKER-USER.
#   - Trafego para servicos do HOST (ex.: sshd) passa por INPUT; a politica
#     de INPUT e restritiva.
#
# Estrategia:
#   INPUT        : DROP por padrao; permite loopback, estabelecido/relacionado,
#                  ICMP(v6), DHCP e LAN (192.168.18.0/24) para 22/53/80/443.
#   DOCKER-USER  : permite entrada pela NIC fisica apenas da LAN; descarta o
#                  resto. Trafego vindo das bridges (container->fora) cai no
#                  RETURN final e NAO e afetado.
#
# Uso: firewall.sh {apply|rollback|status}
# =========================================================================
set -euo pipefail

IPT=/sbin/iptables
IP6T=/sbin/ip6tables
LAN=192.168.18.0/24
LAN6=fe80::/10
NIC=enp6s0
CHAIN=HOMELAB-INPUT

apply_v4() {
    $IPT -N "$CHAIN" 2>/dev/null || $IPT -F "$CHAIN"
    $IPT -A "$CHAIN" -i lo -j ACCEPT
    $IPT -A "$CHAIN" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
    $IPT -A "$CHAIN" -p icmp -j ACCEPT
    $IPT -A "$CHAIN" -p udp --sport 67 --dport 68 -j ACCEPT
    $IPT -A "$CHAIN" -p udp --dport 68 -j ACCEPT
    $IPT -A "$CHAIN" -s "$LAN" -p tcp -m multiport --dports 22,53,80,443 -j ACCEPT
    $IPT -A "$CHAIN" -s "$LAN" -p udp --dport 53 -j ACCEPT
    $IPT -A "$CHAIN" -j DROP
    $IPT -C INPUT -j "$CHAIN" 2>/dev/null || $IPT -I INPUT 1 -j "$CHAIN"

    # DOCKER-USER: avalia FORWARD antes do Docker. Descarta apenas conexoes
    # NEW vindas da NIC fisica que nao sejam da LAN. O retorno de conexoes
    # ESTABLISHED dos containers (internet) cai no RETURN final e permanece.
    $IPT -F DOCKER-USER 2>/dev/null || true
    $IPT -A DOCKER-USER -i "$NIC" -s "$LAN" -j RETURN
    $IPT -A DOCKER-USER -i "$NIC" -m conntrack --ctstate NEW -j DROP
    $IPT -A DOCKER-USER -j RETURN

    $IPT -P INPUT DROP
}

apply_v6() {
    $IP6T -N "$CHAIN" 2>/dev/null || $IP6T -F "$CHAIN"
    $IP6T -A "$CHAIN" -i lo -j ACCEPT
    $IP6T -A "$CHAIN" -m conntrack --ctstate ESTABLISHED,RELATED -j ACCEPT
    $IP6T -A "$CHAIN" -p ipv6-icmp -j ACCEPT
    $IP6T -A "$CHAIN" -p udp --dport 546 -j ACCEPT
    $IP6T -A "$CHAIN" -s "$LAN6" -p tcp -m multiport --dports 22,53,80,443 -j ACCEPT
    $IP6T -A "$CHAIN" -s "$LAN6" -p udp --dport 53 -j ACCEPT
    $IP6T -A "$CHAIN" -j DROP
    $IP6T -C INPUT -j "$CHAIN" 2>/dev/null || $IP6T -I INPUT 1 -j "$CHAIN"

    $IP6T -F DOCKER-USER 2>/dev/null || true
    $IP6T -A DOCKER-USER -i "$NIC" -s "$LAN6" -j RETURN
    $IP6T -A DOCKER-USER -i "$NIC" -m conntrack --ctstate NEW -j DROP
    $IP6T -A DOCKER-USER -j RETURN

    $IP6T -P INPUT DROP
}

rollback() {
    $IPT -P INPUT ACCEPT
    $IPT -D INPUT -j "$CHAIN" 2>/dev/null || true
    $IPT -F "$CHAIN" 2>/dev/null || true
    $IPT -X "$CHAIN" 2>/dev/null || true
    $IPT -F DOCKER-USER 2>/dev/null || true
    $IP6T -P INPUT ACCEPT
    $IP6T -D INPUT -j "$CHAIN" 2>/dev/null || true
    $IP6T -F "$CHAIN" 2>/dev/null || true
    $IP6T -X "$CHAIN" 2>/dev/null || true
    $IP6T -F DOCKER-USER 2>/dev/null || true
    echo "rollback aplicado (INPUT ACCEPT)"
}

case "${1:-}" in
    apply)    apply_v4; apply_v6; echo "firewall aplicado" ;;
    rollback) rollback ;;
    status)
        echo "-- IPv4 INPUT policy: $($IPT -S INPUT | awk '/^-P/{print $3}')"
        echo "-- IPv6 INPUT policy: $($IP6T -S INPUT | awk '/^-P/{print $3}')"
        $IPT -S "$CHAIN" 2>/dev/null | sed 's/^/  /'
        ;;
    *) echo "uso: $0 {apply|rollback|status}"; exit 2 ;;
esac
