$ErrorActionPreference = "Stop"
$p=Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $p
New-Item -ItemType Directory -Force -Path "$p\work\temp" | Out-Null
$env:TEMP="$p\work\temp"
$env:TMP=$env:TEMP
$compiler="$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /utf8output /codepage:65001 /out:EZLight.exe /win32icon:src\app.ico /win32manifest:src\manifest.xml /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /r:lib\Microsoft.Web.WebView2.Core.dll /r:lib\Microsoft.Web.WebView2.WinForms.dll src\EZLight.cs
if($LASTEXITCODE -ne 0){throw "Compile failed"}
Get-Item -LiteralPath "$p\EZLight.exe" | Select-Object FullName, Length, LastWriteTime
