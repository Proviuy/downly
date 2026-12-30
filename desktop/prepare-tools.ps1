$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$tools = Join-Path $PWD "tools"
New-Item -ItemType Directory -Force -Path $tools | Out-Null
$headers = @{"User-Agent"="Downly-Desktop-Build";"Accept"="application/vnd.github+json"}
if ($env:GH_TOKEN) { $headers["Authorization"] = "Bearer $env:GH_TOKEN" }

function Get-ReleaseAsset($repository, $release, $name, $destination) {
  $uri = "https://api.github.com/repos/$repository/releases/$release"
  $info = Invoke-RestMethod -Uri $uri -Headers $headers
  $asset = @($info.assets | Where-Object { $_.name -eq $name })
  if ($asset.Count -ne 1) { throw "No se encontro el archivo oficial $name" }
  $digest = $asset[0].digest
  if (!$digest -or $digest -notmatch '^sha256:[a-fA-F0-9]{64}$') { throw "No se pudo verificar SHA-256 de $name" }
  Invoke-WebRequest -Uri $asset[0].browser_download_url -OutFile $destination
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash.ToLowerInvariant()
  if ($actual -ne $digest.Substring(7).ToLowerInvariant()) {
    Remove-Item -LiteralPath $destination -Force
    throw "SHA-256 incorrecto para $name"
  }
  Write-Host "Archivo oficial verificado: $name"
  return $info.tag_name
}
$ytVersion = Get-ReleaseAsset "yt-dlp/yt-dlp" "tags/2026.12.12" "yt-dlp.exe" (Join-Path $tools "yt-dlp.exe")
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/yt-dlp/yt-dlp/$ytVersion/LICENSE" -OutFile (Join-Path $tools "yt-dlp-LICENSE.txt")

$workspace = Join-Path ([System.IO.Path]::GetTempPath()) ("downly-ffmpeg-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $workspace | Out-Null
try {
  $archive = Join-Path $workspace "ffmpeg.zip"
  $ffVersion = Get-ReleaseAsset "FFmpeg-Builds/FFmpeg-Builds" "tags/autobuild-2026-12-30-12-43" "ffmpeg-n9.1-69-g8cae55430e-win64-lgpl-shared-9.1.zip" $archive
  Expand-Archive -LiteralPath $archive -DestinationPath (Join-Path $workspace "unpacked")
  $ffExe = Get-ChildItem (Join-Path $workspace "unpacked") -Recurse -Filter "ffmpeg.exe" | Select-Object -First 1
  if (!$ffExe) { throw "FFmpeg no se encontro en el paquete oficial" }
  Copy-Item -Path (Join-Path $ffExe.Directory.FullName "*") -Destination $tools -Recurse -Force
  $licenseDir = Join-Path $tools "ffmpeg-notices"
  New-Item -ItemType Directory -Force -Path $licenseDir | Out-Null
  Get-ChildItem (Join-Path $workspace "unpacked") -File -Recurse | Where-Object { $_.Name -match '^(LICENSE|COPYING|README|NOTICE)' } | ForEach-Object { Copy-Item -LiteralPath $_.FullName -Destination $licenseDir -Force }
} finally { Remove-Item -LiteralPath $workspace -Recurse -Force -ErrorAction SilentlyContinue }

$node = (Get-Command node.exe).Source
Copy-Item -LiteralPath $node -Destination (Join-Path $tools "node.exe") -Force
$nodeLicense = Join-Path (Split-Path $node) "LICENSE"
if (Test-Path $nodeLicense) { Copy-Item -LiteralPath $nodeLicense -Destination (Join-Path $tools "node-LICENSE.txt") }

@"
yt-dlp: $ytVersion
FFmpeg: $ffVersion
yt-dlp original: https://github.com/yt-dlp/yt-dlp/releases/tag/$ytVersion
FFmpeg original y compilacion: https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/$ffVersion
Node.js: https://nodejs.org/
"@ | Set-Content -Path (Join-Path $tools "sources.txt") -Encoding UTF8
& (Join-Path $tools "yt-dlp.exe") --version
if ($LASTEXITCODE -ne 0) { throw "yt-dlp no inicio" }
& (Join-Path $tools "ffmpeg.exe") -version | Select-Object -First 1
if ($LASTEXITCODE -ne 0) { throw "FFmpeg no inicio" }
& (Join-Path $tools "ffprobe.exe") -version | Select-Object -First 1
if ($LASTEXITCODE -ne 0) { throw "FFprobe no inicio" }
& (Join-Path $tools "node.exe") --version
if ($LASTEXITCODE -ne 0) { throw "Node no inicio" }
