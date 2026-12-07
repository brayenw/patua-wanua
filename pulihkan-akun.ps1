param([switch]$Install, [string]$NodePath)
$ErrorActionPreference = 'Stop'
if (!$NodePath) { $NodePath = (Get-Command node.exe).Source }

if ($Install) {
  $powershell = Join-Path $PSHOME 'powershell.exe'
  $arguments = '-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $PSCommandPath + '" -NodePath "' + $NodePath + '"'
  $key = 'HKCU:\Software\Classes\patuawanua-pemulihan'
  New-Item -Path "$key\shell\open\command" -Force | Out-Null
  Set-Item -LiteralPath $key -Value 'URL:Pemulihan Akun PATUA WANUA'
  New-ItemProperty -LiteralPath $key -Name 'URL Protocol' -Value '' -PropertyType String -Force | Out-Null
  # The URL only launches this window. No part of it is passed as an argument.
  Set-Item -LiteralPath "$key\shell\open\command" -Value ('"' + $powershell + '" ' + $arguments)
  $programs = [Environment]::GetFolderPath('Programs')
  $shell = New-Object -ComObject WScript.Shell
  $shortcut = $shell.CreateShortcut((Join-Path $programs 'Pulihkan Akun PATUA WANUA.lnk'))
  $shortcut.TargetPath = $powershell
  $shortcut.Arguments = $arguments
  $shortcut.WorkingDirectory = $PSScriptRoot
  $shortcut.Description = 'Buat kata sandi baru untuk dashboard PATUA WANUA'
  $shortcut.Save()
  return
}

Add-Type -AssemblyName PresentationFramework
[xml]$layout = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
  xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml" Title="Pulihkan Akun PATUA WANUA"
  Width="450" SizeToContent="Height" ResizeMode="NoResize" WindowStartupLocation="CenterScreen"
  FontFamily="Segoe UI" FontSize="15" Background="#F7F7F0">
  <StackPanel Margin="26">
    <TextBlock Text="PATUA &amp; WANUA" FontWeight="SemiBold" Foreground="#20553C"/>
    <TextBlock Text="Buat kata sandi baru" FontSize="27" Margin="0,8,0,4"/>
    <TextBlock TextWrapping="Wrap" Text="Gunakan tepat 8 karakter untuk kata sandi baru."/>
    <Label Content="Kata sandi baru" Target="{Binding ElementName=First}" Padding="0" Margin="0,18,0,4"/>
    <PasswordBox Name="First" MaxLength="256" Padding="6" AutomationProperties.Name="Kata sandi baru"/>
    <Label Content="Ulangi kata sandi baru" Target="{Binding ElementName=Again}" Padding="0" Margin="0,12,0,4"/>
    <PasswordBox Name="Again" MaxLength="256" Padding="6" AutomationProperties.Name="Ulangi kata sandi baru"/>
    <TextBlock Name="Feedback" TextWrapping="Wrap" Margin="0,10,0,0" Foreground="#843B25" AutomationProperties.LiveSetting="Polite"/>
    <StackPanel Orientation="Horizontal" HorizontalAlignment="Right" Margin="0,12,0,0">
      <Button Name="Cancel" Content="Batal" Padding="12,6" Margin="0,0,8,0" IsCancel="True"/>
      <Button Name="Save" Content="Simpan kata sandi" Padding="12,6" IsDefault="True" Background="#20553C" Foreground="White"/>
    </StackPanel>
  </StackPanel>
</Window>
'@
$window = [Windows.Markup.XamlReader]::Load((New-Object System.Xml.XmlNodeReader $layout))
$first = $window.FindName('First')
$again = $window.FindName('Again')
$feedback = $window.FindName('Feedback')
$save = $window.FindName('Save')
$helper = Join-Path $PSScriptRoot 'akun-lokal.mjs'
$window.Add_ContentRendered({ $first.Focus() | Out-Null })
$save.Add_Click({
  # UTF-32 uses four bytes per Unicode code point, including emoji.
  $characterCount = [Text.Encoding]::UTF32.GetByteCount($first.Password) / 4
  if ($characterCount -ne 8 -or [string]::IsNullOrWhiteSpace($first.Password)) {
    $feedback.Text = 'Gunakan tepat 8 karakter untuk kata sandi baru.'
    $first.Focus() | Out-Null
    return
  }
  if (![string]::Equals($first.Password, $again.Password, [StringComparison]::Ordinal)) {
    $feedback.Text = 'Kedua isian belum sama. Periksa kata sandi kedua.'
    $again.Focus() | Out-Null
    return
  }
  $save.IsEnabled = $false
  $feedback.Text = 'Menyimpan kata sandi...'
  $window.UpdateLayout()
  $window.Dispatcher.Invoke([Action]{}, [Windows.Threading.DispatcherPriority]::Render)
  try {
    # UTF-8 input travels through a pipe, never through a command-line argument.
    $OutputEncoding = New-Object Text.UTF8Encoding($false)
    $payload = @{password = $first.Password} | ConvertTo-Json -Compress
    $username = $payload | & $NodePath $helper simpan-dari-windows
    if ($LASTEXITCODE -ne 0 -or !$username) { throw 'Gagal menyimpan.' }
    $first.Clear()
    $again.Clear()
    [Windows.MessageBox]::Show($window, ("Kata sandi sudah diganti. Kembali ke halaman masuk dan gunakan nama pengguna " + $username + "."), 'Kata sandi tersimpan', 'OK', 'Information') | Out-Null
    $window.Close()
  } catch {
    $feedback.Text = 'Belum tersimpan. Gunakan akun Windows pengelola di komputer tempat dashboard dipasang, lalu coba lagi.'
    $save.IsEnabled = $true
  }
})
$window.ShowDialog() | Out-Null
