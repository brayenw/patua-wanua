param([switch]$Setup, [ValidateSet('app','owner','admin')][string]$Credential, [switch]$CopyAdminPassword, [switch]$CopyDatabasePassword, [switch]$PasangPemulihan)
$ErrorActionPreference = 'Stop'
$folder = Join-Path $env:LOCALAPPDATA 'PatuaWanua'
$cluster = Join-Path $folder 'postgres'
$bin = Join-Path $PSScriptRoot 'node_modules/@embedded-postgres/windows-x64/native/bin'
if ($PasangPemulihan) {
  & (Join-Path $PSScriptRoot 'pulihkan-akun.ps1') -Install
  return
}

function Read-Account([string]$name) {
  Import-Clixml -LiteralPath (Join-Path $folder "$name.xml")
}
function New-Account([string]$name, [string]$username) {
  $file = Join-Path $folder "$name.xml"
  if (Test-Path -LiteralPath $file) { return }
  # Six random bytes encode to exactly eight Base64 characters for the dashboard.
  $byteCount = if ($name -eq 'admin') { 6 } else { 30 }
  $bytes = New-Object byte[] $byteCount
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $secret = ConvertTo-SecureString ([Convert]::ToBase64String($bytes)) -AsPlainText -Force
  $account = New-Object Management.Automation.PSCredential($username, $secret)
  $account | Export-Clixml -LiteralPath $file -NoClobber
}
if ($CopyAdminPassword) {
  Set-Clipboard -Value ((Read-Account 'admin').GetNetworkCredential().Password)
  Write-Output 'Kata sandi dashboard telah disalin ke clipboard.'
  return
}
if ($CopyDatabasePassword) {
  Set-Clipboard -Value ((Read-Account 'owner').GetNetworkCredential().Password)
  Write-Output 'Kata sandi pengelola PostgreSQL telah disalin ke clipboard.'
  return
}
if ($Credential) {
  $account = Read-Account $Credential
  @{ username = $account.UserName; password = $account.GetNetworkCredential().Password } | ConvertTo-Json -Compress
  return
}
if ($Setup) {
  New-Item -ItemType Directory -Path $folder -Force | Out-Null
  New-Account 'owner' 'patua_owner'
  New-Account 'app' 'patua_app'
  New-Account 'admin' 'admin.patua'
  if (!(Test-Path -LiteralPath (Join-Path $cluster 'PG_VERSION'))) {
    $pwfile = Join-Path $folder ([IO.Path]::GetRandomFileName())
    try {
      [IO.File]::WriteAllText($pwfile, (Read-Account 'owner').GetNetworkCredential().Password, [Text.Encoding]::ASCII)
      & (Join-Path $bin 'initdb.exe') -D $cluster -U patua_owner --auth=scram-sha-256 "--pwfile=$pwfile" --encoding=UTF8 --locale=C
      if ($LASTEXITCODE -ne 0) { throw 'Inisialisasi PostgreSQL gagal.' }
    } finally { if (Test-Path -LiteralPath $pwfile) { Remove-Item -LiteralPath $pwfile } }
  }
}
if (!(Test-Path -LiteralPath (Join-Path $cluster 'PG_VERSION'))) { throw 'Jalankan pemasangan PostgreSQL terlebih dahulu.' }
$pgctl = Join-Path $bin 'pg_ctl.exe'
& $pgctl -D $cluster status | Out-Null
if ($LASTEXITCODE -ne 0) {
  $log = Join-Path $folder 'postgres.log'
  $arguments = @('-D', ('"' + $cluster + '"'), '-l', ('"' + $log + '"'), '-o', '"-p 55432 -h 127.0.0.1"', '-w', 'start')
  $process = Start-Process -FilePath $pgctl -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $folder 'startup.log') -RedirectStandardError (Join-Path $folder 'startup-error.log')
  if (!$process.WaitForExit(65000)) { throw 'Waktu tunggu startup PostgreSQL habis. Periksa postgres.log di folder PatuaWanua.' }
  & $pgctl -D $cluster status | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL gagal berjalan. Periksa postgres.log di folder PatuaWanua.' }
}
