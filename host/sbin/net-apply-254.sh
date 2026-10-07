#!/bin/bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
LOG=/var/log/net-254.log
exec >>"$LOG" 2>&1
echo "=== $(date -Is) APPLY static 192.168.18.254 ==="
BK=/root/net-254-backup-20261003

# Derruba o DHCP ANTES de trocar a config (ifdown precisa da config antiga).
ifdown enp6s0 2>&1 || true
pkill -x dhcpcd 2>/dev/null || true
ip -4 addr flush dev enp6s0 2>/dev/null || true

cp -a "$BK/interfaces.static" /etc/network/interfaces
ifup enp6s0 2>&1 || true
sleep 6

IPOK=0; GWOK=0; EXTOK=0; SVC=0
ip -4 addr show enp6s0 | grep -q '192.168.18.254/24' && IPOK=1
ping -c2 -W2 192.168.18.1 >/dev/null 2>&1 && GWOK=1
ping -c2 -W3 94.140.14.14 >/dev/null 2>&1 && EXTOK=1
code=$(curl -sk -o /dev/null -w '%{http_code}' --max-time 8 \
       --resolve home.home.arpa:443:127.0.0.1 https://home.home.arpa/ 2>/dev/null)
[ "$code" = "401" ] && SVC=1
echo "IPOK=$IPOK GWOK=$GWOK EXTOK=$EXTOK SVC=$SVC code=$code"

if [ "$IPOK" = 1 ] && [ "$GWOK" = 1 ]; then
    systemctl stop net-rollback.timer 2>/dev/null || true
    systemctl reset-failed net-rollback.service 2>/dev/null || true
    {
        echo "IP FIXO 192.168.18.254 APLICADO E VALIDADO"
        echo "Data: $(date -Is)"
        echo "Checks: IPOK=$IPOK GWOK=$GWOK EXTOK=$EXTOK SVC=$SVC (http=$code)"
        echo "--- ip addr ---"; ip -4 addr show enp6s0
        echo "--- rota ---"; ip route
        echo "--- resolv.conf ---"; cat /etc/resolv.conf
    } > /opt/reports/ip-fixo-254.txt
    echo "SUCCESS"
else
    echo "FAIL -> rollback imediato"
    systemctl stop net-rollback.timer 2>/dev/null || true
    /usr/local/sbin/net-rollback-254.sh
fi
