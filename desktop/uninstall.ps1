# Ironclad Quant - remove the desktop app from this PC (current user only).
# Your saved picks, slips and settings live in your browser and are NOT deleted.
$ErrorActionPreference = 'Continue'
Set-Location -LiteralPath $env:TEMP

$Dest      = Join-Path $env:LOCALAPPDATA 'Programs\Ironclad Quant'
$StartDir  = Join-Path ([Environment]::GetFolderPath('Programs')) 'Ironclad Quant'
$DeskLnk   = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Ironclad Quant.lnk'
$UninstKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\IroncladQuant'

Write-Host ''
Write-Host '  Removing Ironclad Quant from this PC...' -ForegroundColor Cyan
foreach ($p in @($DeskLnk, $StartDir)) {
  if (Test-Path -LiteralPath $p) { Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue }
}
if (Test-Path -LiteralPath $UninstKey) { Remove-Item -LiteralPath $UninstKey -Recurse -Force -ErrorAction SilentlyContinue }

# The program folder is removed a moment after this window closes (this script lives in it).
if (Test-Path -LiteralPath $Dest) {
  $cmdArgs = '/c timeout /t 3 /nobreak >nul & rmdir /s /q "' + $Dest + '"'
  Start-Process -FilePath $env:ComSpec -ArgumentList $cmdArgs -WindowStyle Hidden -WorkingDirectory $env:TEMP
}
Write-Host '  Done. Your saved picks and settings stay in your browser.' -ForegroundColor Green
Start-Sleep -Seconds 2
exit 0
