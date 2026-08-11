#!/bin/sh
set -eu
PW=$(docker exec imis_db printenv MYSQL_ROOT_PASSWORD)
docker exec imis_db mysql -uroot -p"$PW" iims_school_system -N -e "SELECT config_key, LEFT(config_value,24) FROM system_config WHERE config_key LIKE '%openai%' OR config_key LIKE '%OPENAI%' OR config_key LIKE '%ocr%' LIMIT 20;" 2>/dev/null || true
echo "--- env backups ---"
for f in /var/www/imis/.env* /root/.env /root/.imis.env; do
  [ -f "$f" ] && grep -h 'OPENAI_API_KEY=sk-' "$f" 2>/dev/null | sed 's/sk-[^ ]*/sk-***/' || true
done
echo "--- grep sk in imis dir (masked) ---"
grep -r 'OPENAI_API_KEY=sk-' /var/www/imis --include='*.env*' 2>/dev/null | sed 's/sk-[^ ]*/sk-***/' | head -5 || echo none
