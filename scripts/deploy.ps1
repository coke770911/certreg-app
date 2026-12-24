#Requires -Version 7
<#
部署到正式機並備份程式碼 (在開發機執行)

用法：
  npm run deploy:check   只檢查，不更新正式機、不寫入備份
  npm run deploy:prod    部署，成功後備份程式碼

流程：
  1. 本機檢查：在 main 分支、沒有未提交的變更、與 GitHub 的 main 相同
  2. 以 WinRM (目前登入的網域帳號，Kerberos) 連到正式機：git 更新 → 安裝套件 → 編譯前端 → PM2 重啟
  3. 驗證：占用通訊埠的程序必須是 PM2 管理的程序，且健康檢查正常
  4. 把這個版本的程式碼壓縮到備份資料夾：<系統名稱>yyyymmdd.zip，當天已有檔案時加 -1、-2…
     (只含版控內的檔案，不含 .env、backend/data 等機密與個資)

設定讀取 backend/.env 的 DEPLOY_*。
#>
[CmdletBinding()]
param([switch]$Check)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
[string]$root = Split-Path -Parent $PSScriptRoot

function Read-DeployConfig {
  [OutputType([hashtable])]
  param([string]$Path)
  [hashtable]$config = @{}
  foreach ($line in Get-Content -LiteralPath $Path -Encoding utf8) {
    if ($line -match '^(DEPLOY_[A-Z0-9_]+)=(.*)$') { $config[$Matches[1]] = $Matches[2].Trim() }
  }
  foreach ($key in 'DEPLOY_HOST', 'DEPLOY_DIR', 'DEPLOY_PM2_APP', 'DEPLOY_PM2_HOME', 'DEPLOY_PM2_BIN', 'DEPLOY_BACKUP_DIR', 'DEPLOY_BACKUP_NAME') {
    if (-not $config[$key]) { throw "backend/.env 缺少 $key" }
  }
  return $config
}

function Invoke-LocalGit {
  [OutputType([string])]
  param([string[]]$GitArgs)
  [string[]]$output = & git -C $root @GitArgs
  if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') 失敗" }
  return ($output -join "`n").Trim()
}

# 當天第一個檔案不加編號，之後依序 -1、-2…
function Get-BackupPath {
  [OutputType([string])]
  param([string]$Dir, [string]$Name)
  [string]$base = "$Name$(Get-Date -Format 'yyyyMMdd')"
  [string]$path = Join-Path $Dir "$base.zip"
  for ([int]$i = 1; Test-Path -LiteralPath $path; $i++) { $path = Join-Path $Dir "$base-$i.zip" }
  return $path
}

[hashtable]$config = Read-DeployConfig (Join-Path $root 'backend/.env')

Write-Host '── 本機檢查'
if ((Invoke-LocalGit 'branch', '--show-current') -ne 'main') { throw '目前不在 main 分支' }
if (Invoke-LocalGit 'status', '--porcelain', '--untracked-files=no') { throw '還有未提交的變更，請先 commit 並 push' }
[void](Invoke-LocalGit 'fetch', '--quiet', 'origin', 'main')
[string]$commit = Invoke-LocalGit 'rev-parse', 'HEAD'
if ($commit -ne (Invoke-LocalGit 'rev-parse', 'origin/main')) { throw '本機 main 與 GitHub 不同，請先 push 或 pull' }
[string]$version = (Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json).version
Write-Host "  版本 v$version ($($commit.Substring(0, 7)))"
if (-not (Test-Path -LiteralPath $config.DEPLOY_BACKUP_DIR)) { throw '無法存取備份資料夾' }
Write-Host "  備份檔名 $(Split-Path -Leaf (Get-BackupPath $config.DEPLOY_BACKUP_DIR $config.DEPLOY_BACKUP_NAME))"

# 以下在正式機執行 (Windows PowerShell 5.1)
[scriptblock]$remote = {
  param([hashtable]$Config, [string]$Commit, [bool]$CheckOnly)
  $ErrorActionPreference = 'Stop'
  [string]$dir = $Config.DEPLOY_DIR
  [string]$app = $Config.DEPLOY_PM2_APP
  $env:PM2_HOME = $Config.DEPLOY_PM2_HOME
  $env:GIT_SSH_COMMAND = 'ssh -o BatchMode=yes -o ConnectTimeout=15'
  Set-Location -LiteralPath $dir

  # 經由 cmd 合併錯誤輸出，避免 PowerShell 5.1 把 stderr 的一般訊息當成錯誤
  function Invoke-Step([string]$Command) {
    [string[]]$output = & cmd.exe /d /c "$Command 2>&1"
    if ($LASTEXITCODE -ne 0) { throw "指令失敗：$Command`n$(($output | Select-Object -Last 20) -join "`n")" }
    return ($output -join "`n").Trim()
  }
  function Get-AppPid {
    [string]$value = Invoke-Step "node `"$($Config.DEPLOY_PM2_BIN)`" pid $app"
    if ($value -notmatch '(?m)^(\d+)\s*$' -or [int]$Matches[1] -eq 0) { return 0 }
    return [int]$Matches[1]
  }
  function Get-PortPid([int]$Port) {
    $listener = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($listener) { return [int]$listener.OwningProcess }
    return 0
  }

  # 確認 PM2 服務在線上再呼叫 pm2，否則 pm2 會另外啟動一個背景程式
  $pipe = New-Object IO.Pipes.NamedPipeClientStream('.', 'rpc.sock', 'InOut')
  try { $pipe.Connect(3000) } catch { throw '正式機的 PM2 服務沒有執行' } finally { $pipe.Dispose() }

  [string]$portLine = Get-Content "$dir\backend\.env" -Encoding UTF8 | Where-Object { $_ -match '^PORT=\d+' } | Select-Object -First 1
  if (-not $portLine) { throw '正式機 backend/.env 沒有設定 PORT' }
  [int]$port = $portLine.Split('=')[1].Trim()
  [string]$before = Invoke-Step 'git rev-parse HEAD'
  if (Invoke-Step 'git status --porcelain --untracked-files=no') { throw '正式機的程式碼被直接修改過，請先處理再部署' }
  [int]$appPid = Get-AppPid
  if ((Invoke-Step "node `"$($Config.DEPLOY_PM2_BIN)`" jlist") -notmatch "`"name`":`"$app`"") { throw "PM2 沒有 $app" }
  [int]$portPid = Get-PortPid $port
  "  目前版本 $($before.Substring(0, 7))，PM2 程序 $appPid，占用 $port 埠的程序 $portPid"
  if ($portPid -ne $appPid) { '  ⚠ 占用通訊埠的不是 PM2 目前管理的程序，對外服務的可能是舊版程式 (部署時會處理)' }
  if ($CheckOnly) { return }

  '── 更新程式碼'
  [void](Invoke-Step 'git fetch origin main')
  [void](Invoke-Step "git merge --ff-only $Commit")
  if ((Invoke-Step 'git rev-parse HEAD') -ne $Commit) { throw '正式機的版本與本機不同' }
  '── 安裝套件並編譯前端'
  [void](Invoke-Step 'npm --prefix backend install --omit=dev --no-save --no-audit --no-fund')
  [void](Invoke-Step 'npm --prefix frontend install --include=dev --no-save --no-audit --no-fund')
  [void](Invoke-Step 'npm run build')

  '── 重新啟動'
  # 先停止再啟動，不用 restart：埠被舊程序占住時 PM2 會自動重試，兩邊同時啟動會多出一個不受管理的程序
  [void](Invoke-Step "node `"$($Config.DEPLOY_PM2_BIN)`" stop $app")
  [datetime]$deadline = (Get-Date).AddSeconds(15)
  while (($portPid = Get-PortPid $port) -ne 0 -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 1 }
  if ($portPid -ne 0) {
    # 只結束殘留的舊程序：必須是同一個 PM2 服務啟動的 node，且不在 PM2 管理清單內
    $stale = Get-CimInstance Win32_Process -Filter "ProcessId=$portPid"
    [int]$daemon = Get-Content (Join-Path $env:PM2_HOME 'pm2.pid')
    [string]$list = Invoke-Step "node `"$($Config.DEPLOY_PM2_BIN)`" jlist"
    if (-not $stale -or $stale.Name -ne 'node.exe' -or [int]$stale.ParentProcessId -ne $daemon -or $list -match "`"pid`":$portPid\b") {
      throw "$port 埠被其他程式占用 (程序 $portPid $($stale.Name))，$app 目前是停止狀態，請先處理"
    }
    "  結束占用 $port 埠的殘留舊程序 $portPid"
    Stop-Process -Id $portPid -Force
    Start-Sleep -Seconds 2
  }
  [void](Invoke-Step "node `"$($Config.DEPLOY_PM2_BIN)`" start $app")

  [bool]$healthy = $false
  $deadline = (Get-Date).AddSeconds(45)
  while (-not $healthy -and (Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 2
    $appPid = Get-AppPid
    $portPid = Get-PortPid $port
    if ($portPid -eq 0 -or $portPid -ne $appPid) { continue }
    try { $healthy = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 5 "http://localhost:$port/api/health").StatusCode -eq 200 } catch { $healthy = $false }
  }
  if (-not $healthy) { throw "重新啟動後網站沒有正常回應，請查看 $dir\logs；更新前的版本是 $before" }
  "  ✔ 網站正常，PM2 程序 $appPid 占用 $port 埠"
}

Write-Host '── 正式機檢查'
Invoke-Command -ComputerName $config.DEPLOY_HOST -Authentication Kerberos -ScriptBlock $remote -ArgumentList $config, $commit, $Check.IsPresent |
  ForEach-Object { Write-Host $_ }
if ($Check) { Write-Host '✔ 檢查完成，沒有做任何變更'; return }

Write-Host '── 備份程式碼'
[string]$temp = Join-Path ([IO.Path]::GetTempPath()) "certreg-$commit.zip"
try {
  [void](Invoke-LocalGit 'archive', '--format=zip', "--output=$temp", $commit)
  [string]$target = Get-BackupPath $config.DEPLOY_BACKUP_DIR $config.DEPLOY_BACKUP_NAME
  # 不加 -Force 覆寫；複製後比對雜湊確認檔案完整
  [IO.File]::Copy($temp, $target, $false)
  if ((Get-FileHash -LiteralPath $temp).Hash -ne (Get-FileHash -LiteralPath $target).Hash) { throw "備份檔內容不完整：$target" }
  Write-Host "  ✔ $(Split-Path -Leaf $target)"
}
catch { throw "網站已部署成功，但備份失敗：$($_.Exception.Message)" }
finally { Remove-Item -LiteralPath $temp -ErrorAction SilentlyContinue }
Write-Host "✔ v$version 部署與備份完成"
