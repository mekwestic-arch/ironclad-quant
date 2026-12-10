# Ironclad Quant - Windows desktop installer
# Installs for the current user only (no admin rights). Puts the app in
# %LOCALAPPDATA%\Programs\Ironclad Quant, adds Desktop and Start menu shortcuts
# that open it in its own app window (Edge, Chrome or Brave in app mode), and
# lists it under Settings > Apps so it can be uninstalled like any program.
# Written for Windows PowerShell 5.1 (built into Windows 10 and 11).
param(
  [string]$Source = $PSScriptRoot,
  [string]$Url = '',
  [switch]$Quiet
)

$ErrorActionPreference = 'Stop'
$AppName    = 'Ironclad Quant'
$AppVersion = '__VERSION__'
$Dest       = Join-Path $env:LOCALAPPDATA 'Programs\Ironclad Quant'
$StartDir   = Join-Path ([Environment]::GetFolderPath('Programs')) 'Ironclad Quant'
$DesktopDir = [Environment]::GetFolderPath('Desktop')
$UninstKey  = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\IroncladQuant'

function Say([string]$Text, [string]$Color) {
  if (-not $Color) { $Color = 'Gray' }
  Write-Host $Text -ForegroundColor $Color
}

function Find-Exe([string[]]$Candidates) {
  foreach ($c in $Candidates) {
    if ($c -and (Test-Path -LiteralPath $c)) { return $c }
  }
  return $null
}

function Find-AppPath([string]$ExeName) {
  foreach ($root in @('HKCU:', 'HKLM:')) {
    try {
      $key = Get-ItemProperty -Path ($root + '\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\' + $ExeName) -ErrorAction Stop
      $v = [string]$key.'(default)'
      if ($v) {
        $v = $v.Trim().Trim('"')
        if (Test-Path -LiteralPath $v) { return $v }
      }
    } catch { }
  }
  return $null
}

function Get-DefaultBrowserProgId {
  try {
    $p = Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\https\UserChoice' -ErrorAction Stop
    return [string]$p.ProgId
  } catch {
    return ''
  }
}

try {
  Say ''
  Say '  IRONCLAD QUANT  -  desktop app installer' 'Cyan'
  Say '  ----------------------------------------' 'DarkGray'

  # ---------------------------------------------------------------- files
  $SourceHtml = Join-Path $Source 'index.html'
  if (-not (Test-Path -LiteralPath $SourceHtml)) {
    throw 'index.html was not found next to the installer. Right-click the zip, choose "Extract All...", then run the installer from the extracted folder.'
  }

  # ---------------------------------------------------------------- browser (app mode needs Edge, Chrome or Brave)
  $pf   = $env:ProgramFiles
  $pf86 = ${env:ProgramFiles(x86)}
  $la   = $env:LOCALAPPDATA
  $Edge = Find-Exe @(($pf86 + '\Microsoft\Edge\Application\msedge.exe'), ($pf + '\Microsoft\Edge\Application\msedge.exe'), ($la + '\Microsoft\Edge\Application\msedge.exe'))
  if (-not $Edge) { $Edge = Find-AppPath 'msedge.exe' }
  $Chrome = Find-Exe @(($pf + '\Google\Chrome\Application\chrome.exe'), ($pf86 + '\Google\Chrome\Application\chrome.exe'), ($la + '\Google\Chrome\Application\chrome.exe'))
  if (-not $Chrome) { $Chrome = Find-AppPath 'chrome.exe' }
  $Brave = Find-Exe @(($pf + '\BraveSoftware\Brave-Browser\Application\brave.exe'), ($la + '\BraveSoftware\Brave-Browser\Application\brave.exe'))

  # Prefer the browser you already use (that is where your saved picks live), then Edge, Chrome, Brave.
  $progId = Get-DefaultBrowserProgId
  $Browser = $null
  $BrowserName = ''
  if (($progId -like 'ChromeHTML*') -and $Chrome) { $Browser = $Chrome; $BrowserName = 'Google Chrome' }
  elseif (($progId -like 'BraveHTML*') -and $Brave) { $Browser = $Brave; $BrowserName = 'Brave' }
  elseif (($progId -like 'MSEdgeHTM*') -and $Edge) { $Browser = $Edge; $BrowserName = 'Microsoft Edge' }
  if (-not $Browser) {
    if ($Edge) { $Browser = $Edge; $BrowserName = 'Microsoft Edge' }
    elseif ($Chrome) { $Browser = $Chrome; $BrowserName = 'Google Chrome' }
    elseif ($Brave) { $Browser = $Brave; $BrowserName = 'Brave' }
  }
  if (-not $Browser) {
    throw 'Could not find Microsoft Edge or Google Chrome on this PC. Install either one, then run the installer again.'
  }

  # ---------------------------------------------------------------- copy the app
  New-Item -ItemType Directory -Force -Path $Dest | Out-Null
  foreach ($f in @('index.html', 'ironclad.ico', 'uninstall.ps1', 'Uninstall Ironclad Quant.cmd', 'README.txt')) {
    $from = Join-Path $Source $f
    if (Test-Path -LiteralPath $from) {
      Copy-Item -LiteralPath $from -Destination (Join-Path $Dest $f) -Force
    }
  }
  # files from a downloaded zip carry a "came from the internet" mark; clear it on our copies
  Get-ChildItem -LiteralPath $Dest -File | ForEach-Object {
    try { Unblock-File -LiteralPath $_.FullName } catch { }
  }
  $Icon = Join-Path $Dest 'ironclad.ico'

  # ---------------------------------------------------------------- local copy or your web address?
  $CfgPath = Join-Path $Dest 'install.json'
  $Saved = $null
  if (Test-Path -LiteralPath $CfgPath) {
    try { $Saved = Get-Content -LiteralPath $CfgPath -Raw | ConvertFrom-Json } catch { $Saved = $null }
  }
  $SavedUrl = ''
  if ($Saved -and $Saved.url) { $SavedUrl = [string]$Saved.url }

  if ((-not $Url) -and (-not $Quiet)) {
    Say ''
    Say '  Where do you use Ironclad Quant today?' 'White'
    Say '   - From a web address (for example your Netlify link): paste it below.'
    Say '     The app will open that address, so your saved picks and slips come along.'
    Say '   - From the file itself, or not sure: just press Enter.'
    Say '     The app will run from the copy installed on this PC.'
    if ($SavedUrl) {
      Say ('     Last time you used: ' + $SavedUrl + '  (press Enter to keep it, or type  local)') 'DarkGray'
    }
    Say ''
    $Url = Read-Host '  Web address'
  }
  $Url = ([string]$Url).Trim().Trim('"').Trim("'").Trim()
  if ((-not $Url) -and $SavedUrl) { $Url = $SavedUrl }
  if ($Url -eq 'local') { $Url = '' }
  if ($Url -and (($Url -match '^[a-zA-Z]:[\\/]') -or ($Url -match '^\\\\') -or ($Url -match '^file:'))) {
    Say '  That is a file on this PC, so the app will use its own installed copy.' 'Yellow'
    $Url = ''
  }
  if ($Url -and ($Url -notmatch '^[a-zA-Z][a-zA-Z0-9+.\-]*://')) { $Url = 'https://' + $Url }
  if ($Url -and ($Url -notmatch '^https?://[^\s/$.?#].[^\s]*$')) {
    Say '  That does not look like a web address, so the app will use the copy on this PC.' 'Yellow'
    $Url = ''
  }

  $LocalUri = ([Uri](Join-Path $Dest 'index.html')).AbsoluteUri
  if ($Url) { $Target = $Url } else { $Target = $LocalUri }
  $LaunchArgs = '--app="' + $Target + '" --window-size=1480,920 --no-first-run --no-default-browser-check'

  # ---------------------------------------------------------------- shortcuts
  $Shell = New-Object -ComObject WScript.Shell
  function New-AppShortcut([string]$Path, [string]$Exe, [string]$Arguments, [string]$Description, [string]$IconPath, [string]$WorkDir) {
    $s = $Shell.CreateShortcut($Path)
    $s.TargetPath = $Exe
    $s.Arguments = $Arguments
    $s.WorkingDirectory = $WorkDir
    if ($IconPath) { $s.IconLocation = $IconPath + ',0' }
    $s.Description = $Description
    $s.Save()
  }
  New-Item -ItemType Directory -Force -Path $StartDir | Out-Null
  $Desc = 'Ironclad Quant - NBA edge and usage terminal'
  New-AppShortcut (Join-Path $DesktopDir 'Ironclad Quant.lnk') $Browser $LaunchArgs $Desc $Icon $Dest
  New-AppShortcut (Join-Path $StartDir 'Ironclad Quant.lnk') $Browser $LaunchArgs $Desc $Icon $Dest
  $PsExe = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
  $UninstallArgs = '-NoProfile -ExecutionPolicy Bypass -File "' + (Join-Path $Dest 'uninstall.ps1') + '"'
  New-AppShortcut (Join-Path $StartDir 'Uninstall Ironclad Quant.lnk') $PsExe $UninstallArgs 'Remove Ironclad Quant from this PC' $Icon $env:TEMP

  # ---------------------------------------------------------------- Settings > Apps entry (current user only)
  try {
    New-Item -Path $UninstKey -Force | Out-Null
    $sizeKb = [int]((Get-ChildItem -LiteralPath $Dest -File | Measure-Object -Property Length -Sum).Sum / 1024)
    New-ItemProperty -Path $UninstKey -Name 'DisplayName' -Value $AppName -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'DisplayVersion' -Value $AppVersion -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'Publisher' -Value 'Ironclad Quant' -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'DisplayIcon' -Value $Icon -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'InstallLocation' -Value $Dest -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'UninstallString' -Value ('"' + $PsExe + '" ' + $UninstallArgs) -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'NoModify' -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'NoRepair' -Value 1 -PropertyType DWord -Force | Out-Null
    New-ItemProperty -Path $UninstKey -Name 'EstimatedSize' -Value $sizeKb -PropertyType DWord -Force | Out-Null
  } catch {
    Say '  (Could not add the Settings > Apps entry; the Start menu has an Uninstall shortcut instead.)' 'DarkGray'
  }

  # ---------------------------------------------------------------- remember the choice, then open the app
  $cfg = New-Object PSObject -Property @{ url = $Url; browser = $Browser; version = $AppVersion; installedAt = (Get-Date).ToString('s') }
  $cfg | ConvertTo-Json | Set-Content -LiteralPath $CfgPath -Encoding UTF8

  Say ''
  Say '  Installed!' 'Green'
  if ($Url) { Say ('  Opens: ' + $Url) } else { Say '  Opens: the copy on this PC (runs without any website)' }
  Say ('  Window: ' + $BrowserName + ' in app mode (no tabs, no address bar)')
  Say '  Shortcuts: Desktop and Start menu  ->  "Ironclad Quant"'
  Say '  Uninstall: Start menu > Ironclad Quant > Uninstall, or Settings > Apps'
  Say ''
  Start-Process -FilePath $Browser -ArgumentList $LaunchArgs
  Say '  Opening Ironclad Quant now. This window closes by itself.' 'DarkGray'
  exit 0
}
catch {
  Say ''
  Say ('  Install failed: ' + $_.Exception.Message) 'Red'
  Say '  Nothing on your PC was harmed. Fix the issue above and run the installer again.' 'Yellow'
  exit 1
}
