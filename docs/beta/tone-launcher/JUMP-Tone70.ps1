param([string]$Uri)
$ErrorActionPreference = 'Stop'
if ($Uri -notin @('jump-tone://open/me80','jump-tone://dock/me80')) { exit 2 }
$roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}) | Where-Object { $_ }
$dirs = @('BOSS\BOSS TONE STUDIO for ME-80','Roland\BOSS TONE STUDIO for ME-80','BOSS TONE STUDIO for ME-80')
$exe = $null
foreach ($r in $roots) { foreach ($d in $dirs) {
  $candidate = Join-Path (Join-Path $r $d) 'BOSS TONE STUDIO for ME-80.exe'
  if (Test-Path -LiteralPath $candidate -PathType Leaf) { $exe = $candidate; break }
} if ($exe) { break } }
Add-Type -AssemblyName System.Windows.Forms
if (-not $exe) { [System.Windows.Forms.MessageBox]::Show('BOSS TONE STUDIO for ME-80 was not found in the standard installation folders.','Bandstudio') | Out-Null; exit 1 }
$process = Get-Process -ErrorAction SilentlyContinue | Where-Object {
  try { $_.Path -eq $exe -and $_.MainWindowHandle -ne 0 } catch { $false }
} | Select-Object -First 1
if (-not $process) { $process = Start-Process -FilePath $exe -PassThru }
if ($Uri -ne 'jump-tone://dock/me80') { exit 0 }
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class JumpToneLayout {
 [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hgt, bool repaint);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int mode);
}
'@
for ($i=0; $i -lt 50; $i++) {
  if ($process.HasExited) { $process = Get-Process -ErrorAction SilentlyContinue | Where-Object { try { $_.Path -eq $exe -and $_.MainWindowHandle -ne 0 } catch { $false } } | Select-Object -First 1 }
  if ($process) { $process.Refresh(); if ($process.MainWindowHandle -ne 0) { break } }
  Start-Sleep -Milliseconds 300
}
if ($process -and $process.MainWindowHandle -ne 0) {
 $rect = [System.Windows.Forms.Screen]::FromHandle($process.MainWindowHandle).WorkingArea
 $half = [int]($rect.Width/2)
 [JumpToneLayout]::ShowWindow($process.MainWindowHandle,9) | Out-Null
 [JumpToneLayout]::MoveWindow($process.MainWindowHandle,$rect.X+$half,$rect.Y,$rect.Width-$half,$rect.Height,$true) | Out-Null
} else { [System.Windows.Forms.MessageBox]::Show('BOSS opened but the window could not be positioned. Use Windows Snap to place it beside Bandstudio.','Bandstudio') | Out-Null }
