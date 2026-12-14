#!/usr/bin/env bash
# Somente --aplicar cria uma fila. Nunca altera a impressora padrão.
set -euo pipefail
export LC_ALL=C
case "${1:---verificar}" in --verificar|--aplicar) ;; *) exit 2 ;; esac
lsusb -d 04b8:1142 >/dev/null || { echo 'L3110 USB ausente'; exit 1; }
mapfile -t uri < <(lpinfo -v | awk 'tolower($2) ~ /^usb:\/\/epson\/l3110([%?]|$)/ {print $2}')
mapfile -t ppd < <(lpinfo -m | awk 'tolower($1) ~ /l3110.*escpr/ {print $1}')
if (( ${#uri[@]} != 1 || ${#ppd[@]} != 1 )); then
  echo 'Exigidos um dispositivo L3110 e um driver ESC/P-R correspondentes.' >&2
  exit 1
fi
runuser -u saned -- scanimage -L | grep -Ei 'epson2:.*L3110' >/dev/null || {
  echo 'O usuário saned não reconheceu a L3110 pelo epson2.' >&2
  exit 1
}
echo 'USB, ESC/P-R e scanner reconhecidos.'
if [[ ${1:-} == --aplicar ]]; then
  lpstat -r | grep -Fx 'scheduler is running' >/dev/null
  if lpstat -p Epson_L3110 >/dev/null 2>&1; then
    echo 'Fila existente preservada. Confira com lpstat -p Epson_L3110.'
    exit 1
  fi
  lpadmin -p Epson_L3110 -E -v "${uri[0]}" -m "${ppd[0]}" -o printer-is-shared=true -o media=A4
  lpstat -p Epson_L3110
fi
