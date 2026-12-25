<#
.SYNOPSIS
    Builds standalone EditSelfInstaller.exe containing both Vencord and Equicord builds with EditSelf baked in.
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$VencordDistDir,

    [Parameter(Mandatory = $true)]
    [string]$VencordCliPath,

    [Parameter(Mandatory = $true)]
    [string]$EquicordAsarPath,

    [Parameter(Mandatory = $true)]
    [string]$EquilotlCliPath,

    [string]$OutputExe = (Join-Path (Split-Path $PSScriptRoot -Parent) "release\EditSelfInstaller.exe")
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) {
    throw "csc.exe not found at $csc"
}

$sourceCs = Join-Path $PSScriptRoot "EditSelfInstaller.cs"
if (-not (Test-Path $sourceCs)) {
    throw "Installer source not found at $sourceCs"
}

$vcRequired = @("patcher.js", "preload.js", "renderer.js", "renderer.css")
foreach ($f in $vcRequired) {
    $p = Join-Path $VencordDistDir $f
    if (-not (Test-Path $p)) {
        throw "Missing required Vencord build file: $p"
    }
}
if (-not (Test-Path $VencordCliPath)) { throw "Missing VencordInstallerCli.exe: $VencordCliPath" }
if (-not (Test-Path $EquicordAsarPath)) { throw "Missing Equicord desktop.asar: $EquicordAsarPath" }
if (-not (Test-Path $EquilotlCliPath)) { throw "Missing EquilotlCli.exe: $EquilotlCliPath" }

# Sanity-check EditSelf is present in Vencord renderer.js
$vcRenderer = [System.IO.File]::ReadAllText((Join-Path $VencordDistDir "renderer.js"))
if (-not $vcRenderer.Contains("EditSelf_Users")) {
    throw "Vencord renderer.js does not contain EditSelf plugin!"
}

$outDir = Split-Path $OutputExe -Parent
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$tempPayloadZip = Join-Path ([System.IO.Path]::GetTempPath()) ("editself_payload_" + [Guid]::NewGuid().ToString("N") + ".zip")

function Add-FileToZip {
    param(
        [System.IO.Compression.ZipArchive]$Archive,
        [string]$SourceFile,
        [string]$EntryName
    )
    $entry = $Archive.CreateEntry($EntryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $inStream = [System.IO.File]::OpenRead($SourceFile)
    try {
        $outStream = $entry.Open()
        try {
            $inStream.CopyTo($outStream)
        } finally {
            $outStream.Dispose()
        }
    } finally {
        $inStream.Dispose()
    }
}

function Add-TextToZip {
    param(
        [System.IO.Compression.ZipArchive]$Archive,
        [string]$Content,
        [string]$EntryName
    )
    $entry = $Archive.CreateEntry($EntryName, [System.IO.Compression.CompressionLevel]::Optimal)
    $outStream = $entry.Open()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($Content)
        $outStream.Write($bytes, 0, $bytes.Length)
    } finally {
        $outStream.Dispose()
    }
}

try {
    Write-Host "Packing embedded payload.zip ..."
    $zipStream = [System.IO.File]::Create($tempPayloadZip)
    try {
        $archive = New-Object System.IO.Compression.ZipArchive($zipStream, [System.IO.Compression.ZipArchiveMode]::Create, $false)
        try {
            foreach ($f in $vcRequired) {
                Add-FileToZip -Archive $archive -SourceFile (Join-Path $VencordDistDir $f) -EntryName ("vencord/dist/" + $f)
            }
            Add-TextToZip -Archive $archive -Content "{}" -EntryName "vencord/dist/package.json"
            Add-FileToZip -Archive $archive -SourceFile $VencordCliPath -EntryName "vencord/VencordInstallerCli.exe"
            Add-FileToZip -Archive $archive -SourceFile $EquicordAsarPath -EntryName "equicord/desktop.asar"
            Add-FileToZip -Archive $archive -SourceFile $EquilotlCliPath -EntryName "equicord/EquilotlCli.exe"
        } finally {
            $archive.Dispose()
        }
    } finally {
        $zipStream.Dispose()
    }

    $zipInfo = Get-Item $tempPayloadZip
    Write-Host ("Payload packed: {0:N2} MB" -f ($zipInfo.Length / 1MB))

    $refDir = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
    Write-Host "Compiling EditSelfInstaller.exe with csc.exe ..."
    & $csc `
        /nologo `
        /optimize+ `
        /target:exe `
        /platform:anycpu `
        /utf8output `
        "/r:$refDir\System.IO.Compression.dll" `
        "/r:$refDir\System.IO.Compression.FileSystem.dll" `
        "/resource:$tempPayloadZip,EditSelfInstaller.payload.zip" `
        "/out:$OutputExe" `
        $sourceCs

    if ($LASTEXITCODE -ne 0) {
        throw "csc.exe failed with exit code $LASTEXITCODE"
    }

    $exeInfo = Get-Item $OutputExe
    Write-Host ("Built successfully: {0} ({1:N2} MB)" -f $exeInfo.FullName, ($exeInfo.Length / 1MB))
} finally {
    if (Test-Path $tempPayloadZip) {
        Remove-Item $tempPayloadZip -Force -ErrorAction SilentlyContinue
    }
}
