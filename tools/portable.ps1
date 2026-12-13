param([string]$Destination="outputs/Prisma")
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$base=New-Item $Destination -ItemType Directory -Force
if (!(Test-Path "$base/java/bin/java.exe")) {
    & "$env:JAVA_HOME/bin/jlink.exe" --add-modules java.se,jdk.unsupported,jdk.crypto.ec,jdk.zipfs,jdk.charsets,jdk.localedata,jdk.management,jdk.naming.dns --include-locales en,pl --strip-debug --no-header-files --no-man-pages --compress=2 --output "$base/java"
    if($LASTEXITCODE){throw 'jlink'}
}
if (!(Test-Path "$base/.runtime/voice/python/python.exe")) {
    New-Item "$base/.runtime" -ItemType Directory -Force | Out-Null
    Copy-Item .runtime/voice "$base/.runtime/voice" -Recurse -Exclude sample.wav,__pycache__,*.pyc
}
# Keep the studio self-contained. Playwright launches the installed Edge or Chrome.
$node=(Get-Command node.exe).Source
$version=& $node -p "process.version"
if ($version -notmatch '^v\d+\.\d+\.\d+$') { throw 'Node.js' }
$license=".build/node-license-$version.txt"
if (!(Test-Path -LiteralPath $license)) {
    New-Item '.build' -ItemType Directory -Force | Out-Null
    Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$version/LICENSE" -OutFile $license
}
$preview=New-Item "$base/.runtime/preview" -ItemType Directory -Force
New-Item "$preview/node_modules" -ItemType Directory -Force | Out-Null
Copy-Item -LiteralPath $node,'frontend/preview.cjs' -Destination $preview -Force
Copy-Item -LiteralPath $license -Destination "$preview/Node-LICENSE.txt" -Force
Copy-Item -LiteralPath 'frontend/node_modules/playwright-core' -Destination "$preview/node_modules" -Recurse -Force
Copy-Item tools/Uruchom.cmd,tools/START.txt,target/prisma-studio.jar,frontend/dist/3rdpartylicenses.txt -Destination $base -Force
Write-Output "Gotowe: $base"
