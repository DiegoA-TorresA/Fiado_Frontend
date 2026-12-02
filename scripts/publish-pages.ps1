param(
    [string]$ApiUrl = "https://fiado-backend.onrender.com/api"
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $repoRoot

Write-Host "Compilando Fiado_Frontend con NEXT_PUBLIC_API=$ApiUrl y basePath=/Fiado_Frontend ..."
$env:NEXT_PUBLIC_BASE_PATH = "/Fiado_Frontend"
$env:NEXT_PUBLIC_API = $ApiUrl.TrimEnd('/')
npm run build
New-Item -ItemType File -Force -Path ".\out\.nojekyll" | Out-Null

$remoteUrl = git remote get-url origin
$tempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("fiado-gh-pages-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $tempDir | Out-Null
try {
    Copy-Item -Path ".\out\*" -Destination $tempDir -Recurse -Force
    Copy-Item -LiteralPath ".\out\.nojekyll" -Destination (Join-Path $tempDir ".nojekyll") -Force
    Set-Location -LiteralPath $tempDir
    git init -b gh-pages | Out-Null
    git add -A
    git commit -m "deploy: publish Fiado_Frontend ($ApiUrl)" | Out-Null
    git remote add origin $remoteUrl
    git push -f origin gh-pages
    Write-Host "Publicado en rama gh-pages correctamente."
} finally {
    Set-Location -LiteralPath $repoRoot
    Remove-Item -Recurse -Force $tempDir -ErrorAction SilentlyContinue
}
