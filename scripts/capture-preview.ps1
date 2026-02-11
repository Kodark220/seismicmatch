param(
  [string]$Output = "preview.png",
  [int]$Width = 1440,
  [int]$Height = 900
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$htmlPath = Join-Path $projectRoot "index.html"

if (-not (Test-Path $htmlPath)) {
  throw "Could not find index.html at $htmlPath"
}

$browserCandidates = @(
  "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles(x86)\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
  "$env:ProgramFiles(x86)\Google\Chrome\Application\chrome.exe"
)

$browser = $browserCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $browser) {
  throw "No Edge/Chrome binary found. Install Microsoft Edge or Google Chrome to use this script."
}

$outputPath = Join-Path $projectRoot $Output
$fileUri = [System.Uri]::new($htmlPath).AbsoluteUri
$userDataDir = Join-Path $projectRoot ".tmp-browser-profile"

if (-not (Test-Path $userDataDir)) {
  New-Item -ItemType Directory -Path $userDataDir | Out-Null
}

& $browser `
  --headless `
  --disable-gpu `
  --hide-scrollbars `
  --no-first-run `
  --no-default-browser-check `
  --disable-crash-reporter `
  "--user-data-dir=$userDataDir" `
  --window-size="$Width,$Height" `
  --virtual-time-budget=3000 `
  "--screenshot=$outputPath" `
  "$fileUri" | Out-Null

if (-not (Test-Path $outputPath)) {
  throw "Screenshot was not generated."
}

Write-Host "Saved screenshot to: $outputPath"
