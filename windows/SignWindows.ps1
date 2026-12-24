param([Parameter(Mandatory)][string]$File,[switch]$VerifyOnly)
$ErrorActionPreference='Stop'
$File=(Resolve-Path -LiteralPath $File).Path
if([IO.Path]::GetExtension($File) -notin '.exe','.msi'){throw 'Expected EXE or MSI'}
if(!$VerifyOnly){
 $thumb=$env:DOKISHELF_SIGN_THUMBPRINT
 if($thumb -notmatch '^[A-Fa-f0-9]{40}$'){throw 'No selected signing certificate'}
 $cert=Get-Item -LiteralPath "Cert:\CurrentUser\My\$thumb"
 if(!$cert.HasPrivateKey -or $cert.NotAfter -le (Get-Date)){throw 'Invalid signing certificate'}
 $tool=(Get-Command signtool.exe -CommandType Application -ErrorAction Stop).Source
 $auth=Get-AuthenticodeSignature -LiteralPath $tool
 if($auth.Status -ne 'Valid' -or $auth.SignerCertificate.Subject -notmatch '^CN=Microsoft '){throw 'Invalid Windows SDK SignTool'}
 & $tool sign /sha1 $thumb /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /d DokiShelf $File
 if($LASTEXITCODE){throw 'SignTool failed'}
}
$s=Get-AuthenticodeSignature -LiteralPath $File
if($s.Status -ne 'Valid' -or !$s.TimeStamperCertificate){throw "Authenticode or timestamp missing or invalid ($($s.Status)) on $File"}
if($env:DOKISHELF_SIGN_THUMBPRINT -and $s.SignerCertificate.Thumbprint -ne $env:DOKISHELF_SIGN_THUMBPRINT){throw 'Wrong signer'}
Write-Output "Verified $File $($s.SignerCertificate.Subject)"
