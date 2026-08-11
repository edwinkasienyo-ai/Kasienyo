#!/bin/sh
set -eu
CONF=/etc/nginx/sites-enabled/themis
SNIP=/var/www/imis/deploy/nginx-snippet-imis-hot-reload.conf
MARK="nginx-snippet-imis-hot-reload"

grep -q "$MARK" "$CONF" 2>/dev/null && { echo "Already patched"; nginx -t && systemctl reload nginx; exit 0; }

# Insert include before first "location ^~ /js/"
awk -v snip="$SNIP" '
  /^[[:space:]]*location \^~ \/js\// && !done {
    print "    include " snip "; # " snip
    done=1
  }
  { print }
' "$CONF" > /tmp/themis.new && mv /tmp/themis.new "$CONF"

nginx -t
systemctl reload nginx
echo "themis nginx hot-reload snippet applied"
