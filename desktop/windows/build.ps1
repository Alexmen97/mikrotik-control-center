[CmdletBinding()]
param([switch]$Test)
$ErrorActionPreference = 'Stop'
if ($Test) {
    dotnet run --project "$PSScriptRoot\..\windows-tests\SessionTests.csproj" -c Release
    if ($LASTEXITCODE -ne 0) { throw 'Test di sessione non riusciti.' }
    return
}

$project = Join-Path $PSScriptRoot 'ControlCenter.csproj'
$version = ([xml](Get-Content -Raw -LiteralPath $project)).Project.PropertyGroup.Version
$output = Join-Path $PSScriptRoot "..\dist\$version\Windows-x64"
$publish = Join-Path $PSScriptRoot 'bin\portable'
dotnet publish $project -c Release -o $publish
if ($LASTEXITCODE -ne 0) { throw 'Pubblicazione Windows non riuscita.' }
New-Item -ItemType Directory -Force -Path $output | Out-Null
Copy-Item -LiteralPath (Join-Path $publish 'MikroTik Control Center - Companion.exe') -Destination $output
Get-Item -LiteralPath (Join-Path $output 'MikroTik Control Center - Companion.exe') | Select-Object FullName, Length
