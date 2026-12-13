# Windows x64, Python 3.11+ with pip. All packages are installed into the project.
$ErrorActionPreference='Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$base=Join-Path $PWD '.runtime/voice'
New-Item $base -ItemType Directory -Force | Out-Null
if (!(Test-Path "$base/python/python.exe")) {
    $package=Join-Path $base 'python.zip'
    Invoke-WebRequest 'https://www.python.org/ftp/python/3.11.9/python-3.11.9-embed-amd64.zip' -OutFile $package
    Expand-Archive -LiteralPath $package -DestinationPath "$base/python" -Force
    Add-Content "$base/python/python311._pth" 'Lib/site-packages'
    python -m pip install --only-binary=:all: --platform win_amd64 --python-version 3.11 --implementation cp --abi cp311 --target "$base/python/Lib/site-packages" piper-tts==1.9.1 onnxruntime==1.32.0
    if ($LASTEXITCODE) {throw 'Błąd instalacji Piper'}
}
foreach($file in 'pl_PL-darkman-medium.onnx','pl_PL-darkman-medium.onnx.json','MODEL_CARD') {
    Invoke-WebRequest "https://huggingface.co/rhasspy/piper-voices/resolve/main/pl/pl_PL/darkman/medium/$file" -OutFile "$base/$file"
}
& "$base/python/python.exe" -I -c "from piper_tts import PiperVoice; PiperVoice.load('.runtime/voice/pl_PL-darkman-medium.onnx');print('Piper OK')"
if ($LASTEXITCODE) {throw 'Sprawdź instalację głosu'}
