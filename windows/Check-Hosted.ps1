# Only used on GitHub-hosted ephemeral Windows runners.
$ErrorActionPreference='Stop'
if($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:GITHUB_REF -ne 'refs/heads/main' -or $env:GITHUB_REPOSITORY -ne 'hhadrien09-byte/DokiShelf'){throw 'Not a hosted DokiShelf main branch runner'}
$setup=Join-Path $PSScriptRoot '../docs/downloads/DokiShelf-Setup-4.6.0-beta.15-x64.exe'
if((Get-FileHash $setup).Hash -ne 'a46962fb3b0bb0a6d89931a746661b5ade63cdaba77d32b692331885fbb7398b'){throw 'Setup hash mismatch'}
$testFolder=Join-Path $env:RUNNER_TEMP 'DokiShelfQa'
New-Item $testFolder -ItemType Directory |Out-Null
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($setup))
$msiStream=$assembly.GetManifestResourceStream('DokiShelf.msi')
$msiPath=Join-Path $testFolder 'candidate.msi'
$file=[IO.File]::Create($msiPath)
try{$msiStream.CopyTo($file)}finally{$file.Dispose();$msiStream.Dispose()}
Set-Content "$msiPath.sha256" 'd612464ff29aec3fe94129b2d232d867b34b13bea13fcba717f3019ade7985f4' -Encoding ascii
$folder = Join-Path $env:LOCALAPPDATA 'Programs\DokiShelf'
$desk = Join-Path ([Environment]::GetFolderPath('DesktopDirectory')) 'DokiShelf.lnk'
$menu = Join-Path ([Environment]::GetFolderPath('Programs')) 'DokiShelf.lnk'
$protocol = 'HKCU:\Software\Classes\dokishelf\shell\open\command'
foreach($p in @($folder,$desk,$menu,'HKCU:\Software\Classes\dokishelf')){
 if(Test-Path -LiteralPath $p){throw "Existing installation or registration found at $p"}
}
function Invoke-DokiMsi([string]$action,[string]$name,[string]$stage){
 $package=Join-Path $testFolder $name
 $expected=(Get-Content -LiteralPath "$package.sha256" -Raw).Trim()
 if((Get-FileHash -LiteralPath $package).Hash -ne $expected){throw 'MSI checksum mismatch'}
 $log=Join-Path $env:TEMP "DokiShelf-$stage.log"
 $process=Start-Process -FilePath "$env:SystemRoot\System32\msiexec.exe" -ArgumentList "$action ""$package"" /qn /norestart /L*v ""$log""" -WindowStyle Hidden -Wait -PassThru
 if($process.ExitCode -ne 0){throw "MSI error $($process.ExitCode). See $log"}
}
function Assert-DokiInstalled([string]$version){
 foreach($p in @($desk,$menu,(Join-Path $folder 'DokiShelf.exe'))){if(!(Test-Path -LiteralPath $p)){throw "Missing $p"}}
 if((Get-Content (Join-Path $folder 'update.json') -Raw|ConvertFrom-Json).version -ne $version){throw 'Incorrect version'}
 $cmd=(Get-Item -LiteralPath $protocol).GetValue('')
 if($cmd -ne """$folder\runtime\pythonw.exe"" -I -B ""$folder\app.py"" --install-uri ""%1"""){throw "Incorrect handler $cmd"}
}
$oldSetup=Join-Path $PSScriptRoot '../docs/downloads/DokiShelf-Setup-4.6.0-beta.14-x64.exe'
if((Get-FileHash $oldSetup).Hash -ne '5f9f2fa931244369a0a017e48a6eeeab05b1453b93bfc4545725407831ca089b'){throw 'Previous setup mismatch'}
$oldAssembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($oldSetup))
$stream=$oldAssembly.GetManifestResourceStream('DokiShelf.msi')
$oldPath=Join-Path $testFolder 'previous.msi'
$file=[IO.File]::Create($oldPath)
try{$stream.CopyTo($file)}finally{$file.Dispose();$stream.Dispose()}
Set-Content "$oldPath.sha256" 'b166f3e9c34f245f247bb3f7ff9cf970e19292c4519e94e08cfbb7f64bf52078' -Encoding ascii
Invoke-DokiMsi '/i' 'previous.msi' 'install'
Assert-DokiInstalled '4.6.0-beta.14'
$testDir=Join-Path $folder 'Bibliotheque\.vault\profiles\test'
New-Item $testDir -ItemType Directory -Force | Out-Null
$save=Join-Path $testDir 'save.dat'
$marker=[guid]::NewGuid().ToString()
Set-Content -LiteralPath $save -Value $marker
$check=$assembly.GetType("Setup").GetMethod("CheckExisting",[Reflection.BindingFlags]'Static,NonPublic')
$check.Invoke($null,[string[]]@($folder))
Invoke-DokiMsi '/i' 'candidate.msi' 'upgrade'
Assert-DokiInstalled '4.6.0-beta.15'
if((Get-Content -LiteralPath $save) -ne $marker){throw 'Upgrade modified save data'}
Invoke-DokiMsi '/fa' 'candidate.msi' 'repair'
Assert-DokiInstalled '4.6.0-beta.15'
if((Get-Content -LiteralPath $save) -ne $marker){throw 'Repair modified save data'}
Invoke-DokiMsi '/x' 'candidate.msi' 'uninstall'
foreach($p in @($desk,$menu,(Join-Path $folder 'DokiShelf.exe'),$protocol)){
 if(Test-Path -LiteralPath $p){throw "Leftover registration or file $p"}
}
if((Get-Content -LiteralPath $save) -ne $marker){throw 'Uninstall modified save data'}
Write-Output 'PASS Windows installation, repair, shortcuts, protocol, uninstall and save preservation'

