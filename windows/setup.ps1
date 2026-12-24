param([Parameter(Mandatory)] [string] $PackageDir,[Parameter(Mandatory)] [string] $Bootstrap,[Parameter(Mandatory)] [string] $OutputDir)
$ErrorActionPreference='Stop'
$msi=(Resolve-Path (Join-Path $PackageDir 'DokiShelf-4.6.0-beta.15-x64.msi')).Path
$Bootstrap=(Resolve-Path $Bootstrap).Path
$s=Get-AuthenticodeSignature $Bootstrap
if($s.Status -ne 'Valid' -or $s.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,'){throw 'WebView2 signature'}
$exe=Join-Path (Resolve-Path $OutputDir) 'DokiShelf-Setup-4.6.0-beta.15-x64.exe'
$icon=Join-Path $PackageDir 'DokiShelf.ico'
if(!(Test-Path $icon)){
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 $z=[IO.Compression.ZipFile]::OpenRead($msi.Replace('.msi','-Portable.zip'))
 try{[IO.Compression.ZipFileExtensions]::ExtractToFile($z.GetEntry('DokiShelf/DokiShelf.ico'),$icon)}finally{$z.Dispose()}
}
& "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /codepage:65001 /r:Microsoft.CSharp.dll /r:System.Windows.Forms.dll "/win32icon:$icon" "/resource:$msi,DokiShelf.msi" "/resource:$Bootstrap,WebView2.exe" "/out:$exe" "$PSScriptRoot\FullSetup.cs"
if($LASTEXITCODE){throw 'Setup build'}
if($env:DOKISHELF_SIGN_THUMBPRINT -or $env:DOKISHELF_REQUIRE_SIGNING){
 & "$PSScriptRoot\SignWindows.ps1" -File $msi -VerifyOnly
 & "$PSScriptRoot\SignWindows.ps1" -File $exe
}
$a=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe))
foreach($key in @('DokiShelf.msi','WebView2.exe')){
 $stream=$a.GetManifestResourceStream($key)
 try{$digest=(Get-FileHash -InputStream $stream).Hash}finally{$stream.Dispose()}
 $original=if($key -eq 'DokiShelf.msi'){$msi}else{$Bootstrap}
 if($digest -ne (Get-FileHash $original).Hash){throw $key}
}
(Get-FileHash $exe).Hash
(Get-Item $exe).Length
