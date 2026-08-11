#!/bin/bash
cd /var/www/imis
node --check routes/public-resource-library.js
node -e "try { require('./routes/public-resource-library'); console.log('REQUIRE_OK'); } catch(e) { console.error('REQUIRE_FAIL', e.message); process.exit(1); }"
grep -i 'Public resource library' logs/imis.out.log | tail -5
grep -i 'Public resource library routes not mounted' logs/imis.out.log | tail -5