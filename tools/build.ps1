param([switch]$Install)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$env:NG_CLI_ANALYTICS='false'
if ($Install -or !(Test-Path frontend/node_modules)) {
    npm --prefix frontend ci --no-fund --no-audit
    if ($LASTEXITCODE) {throw 'npm ci'}
}
npm --prefix frontend run build
if ($LASTEXITCODE) {throw 'Angular'}
mvn -q clean package
if ($LASTEXITCODE) {throw 'Maven'}
Write-Output 'Gotowe: target/prisma-studio.jar'
