# Run as Administrator: extends C: into unallocated SSD space (~130 GB available on this laptop)
# Right-click PowerShell -> Run as administrator, then:
#   Set-ExecutionPolicy -Scope Process Bypass -Force
#   & "C:\Users\PSC-0013\Desktop\BASIC EDUCATION\scripts\extend-c-drive.ps1"

$partition = Get-Partition -DriveLetter C -ErrorAction Stop
$supported = Get-PartitionSupportedSize -DiskNumber $partition.DiskNumber -PartitionNumber $partition.PartitionNumber
$gainGB = [math]::Round(($supported.SizeMax - $partition.Size) / 1GB, 2)
Write-Host "Current C size GB: $([math]::Round($partition.Size/1GB,2))"
Write-Host "Max size GB: $([math]::Round($supported.SizeMax/1GB,2))"
Write-Host "Will gain GB: $gainGB"
if ($gainGB -lt 1) { Write-Host "Nothing to extend."; exit }
$confirm = Read-Host "Extend C drive? (yes/no)"
if ($confirm -ne 'yes') { exit }
Resize-Partition -DiskNumber $partition.DiskNumber -PartitionNumber $partition.PartitionNumber -Size $supported.SizeMax
Write-Host "Done. Free space GB:" ([math]::Round((Get-Volume C).SizeRemaining/1GB,2))
