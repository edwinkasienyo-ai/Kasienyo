#Requires -Version 5.1
$key="$env:USERPROFILE\.ssh\id_ed25519_imis"
$sshHost="root@46.202.135.220"
$remote="/var/www/imis"
scp -o StrictHostKeyChecking=accept-new -i $key "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\scripts\dump-tt-slots-by-grade.js" "${sshHost}:${remote}/scripts/dump-tt-slots-by-grade.js"
ssh -o StrictHostKeyChecking=accept-new -i $key $sshHost "cd $remote; node scripts/dump-tt-slots-by-grade.js"
