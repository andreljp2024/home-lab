#!/bin/bash
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
LOG=/var/log/net-254.log
exec >>"$LOG" 2>&1
echo "=== $(date -Is) ROLLBACK to DHCP ==="
BK=/root/net-254-backup-20261003

ifdown enp6s0 2>&1 || true
pkill -x dhcpcd 2>/dev/null || true
ip -4 addr flush dev enp6s0 2>/dev/null || true

cp -a "$BK/interfaces.dhcp" /etc/network/interfaces
ifup enp6s0 2>&1 || true
sleep 6

ip -4 addr show enp6s0
{
    echo "ROLLBACK EXECUTADO - IP FIXO NAO VALIDADO"
    echo "Data: $(date -Is)"
    echo "Revertido para DHCP. IP atual: $(ip -4 -o addr show enp6s0 | awk '{print $4}')"
} > /opt/reports/ip-fixo-254.txt
echo "ROLLBACK_DONE"
