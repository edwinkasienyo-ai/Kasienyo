#!/bin/sh
# IMIS pre-commit — module size + eager payload guards
set -e
node scripts/check-module-size.js
node scripts/check-eager-payload.js
