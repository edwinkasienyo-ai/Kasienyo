# Paste this ONE line on the VPS if Windows upload already succeeded but SSH deploy failed.
# (Archive must exist: /tmp/imis-deploy-production.tgz)
cd /var/www/imis && tar xzf /tmp/imis-deploy-production.tgz && sed -i 's/\r$//' scripts/vps-deploy-rev683.sh 2>/dev/null; bash scripts/vps-deploy-rev683.sh
