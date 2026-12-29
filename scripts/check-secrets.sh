#!/usr/bin/env bash
# check-secrets.sh — varredura de segredos para o repositório Home Lab (Etapa 30.1).
#
# Uso:
#   scripts/check-secrets.sh            # varre todos os arquivos do working tree
#   scripts/check-secrets.sh <file...>  # varre os arquivos informados
#
# Feito para rodar como guarda pré-commit (ver CONTRIBUTING.md §Fluxo).
# Exit code 0 = nenhum padrão de segredo encontrado; 1 = encontrado.
#
# Ajuste de exceções: os padrões abaixo são conservadores e revisados.
# Não adicionar aqui nomes de arquivos que SÃO segredos — use o .gitignore.

set -u

# Permite invocacao a partir de qualquer diretorio (ex.: /root).
cd "$(dirname "${BASH_SOURCE[0]}")/.."

export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

fail=0
declare -a targets

if [ "$#" -gt 0 ]; then
    targets=("$@")
else
    # Sempadrão: git ls-files (só o que está versionado) — nada dos ignores.
    mapfile -t targets < <(git ls-files)
fi

if [ "${#targets[@]}" -eq 0 ]; then
    echo "check-secrets: nada para varrer."
    exit 0
fi

# Padrões em ERE (grep -E). Cada match é impresso e incrementa fail.
# Nota: acme.json NÃO entra aqui — é um nome de arquivo (protegido pelo
# .gitignore); menção textual em docs é informativa, não segredo.
patterns=(
    'rtsp://[^@/[:space:]]+:[^@/[:space:]]+@'       # credencial RTSP
    '://[^ :/[:space:]]+:[^ :/[:space:]]+@[^ /[:space:]]+'  # user:pass@ host generico
    '%40[^[:space:]"'"'"']*@[^[:space:]"'"'"']'      # credencial URL-codificada (@=%40)
    '\$2[aby]\$[./A-Za-z0-9]{16,}'                   # hash bcrypt
    '\$apr1\$[./A-Za-z0-9]{8,}'                      # hash APR1
    --'---BEGIN [A-Z ]*PRIVATE KEY---'               # chave privada
)

# Arquivos de texto numa lista de documentação podem descrever o FORMATO de
# URLs/credenciais com placeholders (ex.: <host>, <SENHA_URLENCODED>, &hellip;,
# user:pass@). Quando o texto contém esses marcadores, é documentação, não valor.
doc_placeholder_line() {
    echo "$1" | grep -qE '(&hellip;|user:pass@|rtsp://[^ ]*<|<SENHA|[<])'
}

for f in "${targets[@]}"; do
    [ -f "$f" ] || continue
    for pat in "${patterns[@]}"; do
        # shellcheck disable=SC2001
        match=$(grep -nE "$pat" "$f" 2>/dev/null) || continue
        # Se TODAS as linhas casadas forem placeholder de documentação, passa.
        case "$f" in
            CHANGELOG.md|HOME-SERVER.md|README.md|stacks/lightnvr/README.md|stacks/dooria/README.md|stacks/dooria/GO-LIVE.md|stacks/dooria/config/go2rtc/go2rtc.yaml|stacks/dooria/patches/*.patch|docs/*)
                if ! grep -E "$pat" "$f" | grep -vE '(&hellip;|user:pass@|rtsp://[^ ]*<|<SENHA|rtsp://([^ ]*)<|[<])' | grep -q .; then
                    continue 2
                fi
                ;;
        esac
        fail=1
        while IFS= read -r line; do
            echo "SEGREDO: $f -> $line"
        done < <(grep -E "$pat" "$f")
    done
done

# Varredura adicional: valores ativos no cofre local (<repo>/secrets, fora do Git).
# Le chaves sensiveis de arquivos .env/segredos de uma linha e procura o valor
# literal nos arquivos versionados. Nunca imprime o valor do segredo.
declare -a ACTIVE_VALUES=() ACTIVE_META=()
add_active_value() {
    local rel="$1" key="$2" val="$3" i
    for ((i = 0; i < ${#ACTIVE_VALUES[@]}; i++)); do
        [ "${ACTIVE_VALUES[$i]}" = "$val" ] && return 0
    done
    ACTIVE_VALUES+=("$val")
    ACTIVE_META+=("$rel ($key)")
}

scan_active_secret_values() {
    local secdir="$PWD/secrets"
    [ -d "$secdir" ] || return 0
    local f rel key val first
    while IFS= read -r -d '' f; do
        rel=${f#"$secdir"/}
        case "$rel" in
            *.example|*.pub|*.yaml|*.yml|*.json|*.crt|*.pem) continue ;;
        esac
        if grep -qE '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*=' "$f" 2>/dev/null; then
            while IFS='=' read -r key val; do
                case "$key" in
                    ''|'#'*) continue ;;
                    *PASS*|*SECRET*|*TOKEN*|*KEY*|*HASH*|*AUTH*) ;;
                    *) continue ;;
                esac
                val="${val%$'\r'}"
                first="${val:0:1}"
                if [ "$first" = '"' ] || [ "$first" = "'" ]; then
                    val="${val:1:${#val}-2}"
                fi
                case "$val" in
                    ''|*'$'*|*'{'*|*'}'*|*'<'*|*' '*|*'#'*|changeme*|CHANGEME*|example*|EXAMPLE*) continue ;;
                esac
                [ "${#val}" -ge 8 ] || continue
                add_active_value "$rel" "$key" "$val"
            done < "$f"
        elif [ "$(wc -l < "$f")" -le 1 ]; then
            key="(arquivo)"
            val=$(tr -d '\r\n' < "$f")
            first="${val:0:1}"
            if [ "$first" = '"' ] || [ "$first" = "'" ]; then
                val="${val:1:${#val}-2}"
            fi
            case "$val" in
                ''|*'$'*|*'{'*|*'}'*|*'<'*|*' '*|*'#'*|changeme*|CHANGEME*|example*|EXAMPLE*) continue ;;
            esac
            [ "${#val}" -ge 8 ] && add_active_value "$rel" "$key" "$val"
        fi
    done < <(find "$secdir" -type f -print0 2>/dev/null | sort -z)
}

scan_active_secret_values

if [ "${#ACTIVE_VALUES[@]}" -gt 0 ]; then
    valsfile=$(mktemp /tmp/check-secrets-vals.XXXXXX)
    chmod 600 "$valsfile"
    printf '%s\n' "${ACTIVE_VALUES[@]}" > "$valsfile"
    for t in "${targets[@]}"; do
        [ -f "$t" ] || continue
        case "$t" in secrets/*|*/secrets/*) continue ;; esac
        if grep -IqF -f "$valsfile" -- "$t" 2>/dev/null; then
            for ((i = 0; i < ${#ACTIVE_VALUES[@]}; i++)); do
                if grep -IqF -- "${ACTIVE_VALUES[$i]}" "$t" 2>/dev/null; then
                    echo "SEGREDO: $t contem valor ativo de secrets/${ACTIVE_META[$i]}"
                    fail=1
                fi
            done
        fi
    done
    rm -f "$valsfile"
fi

if [ "$fail" -eq 0 ]; then
    echo "check-secrets: OK (${#targets[@]} arquivos varridos)."
else
    echo "check-secrets: padrao(s) de segredo ENCONTRADO(S) acima."
fi
exit "$fail"