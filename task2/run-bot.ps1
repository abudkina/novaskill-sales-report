# Держит бота запущенным: читает task2/.env.local и перезапускает node при падении.
# Учитывает системный прокси Windows (Node сам его не читает без --use-env-proxy).
# Запуск:  powershell -ExecutionPolicy Bypass -File .\run-bot.ps1
Set-Location $PSScriptRoot

$envFile = Join-Path $PSScriptRoot '.env.local'
if (-not (Test-Path -LiteralPath $envFile)) {
  Write-Host 'Нет .env.local — скопируйте .env.example в .env.local и впишите токен.' -ForegroundColor Red
  exit 1
}

$reg = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Internet Settings' -ErrorAction SilentlyContinue
if ($reg.ProxyEnable -eq 1 -and $reg.ProxyServer -and -not $env:HTTPS_PROXY) {
  $proxy = 'http://' + $reg.ProxyServer
  $env:HTTPS_PROXY = $proxy
  $env:HTTP_PROXY = $proxy
  Write-Host "[proxy] использую системный прокси $proxy" -ForegroundColor DarkGray
}

while ($true) {
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] старт bot.mjs" -ForegroundColor Cyan
  node --use-env-proxy (Join-Path $PSScriptRoot 'bot.mjs')
  Write-Host "[$(Get-Date -Format 'HH:mm:ss')] бот остановился, перезапуск через 5 секунд (Ctrl+C — выход)" -ForegroundColor Yellow
  Start-Sleep -Seconds 5
}

