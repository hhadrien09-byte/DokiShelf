param([switch]$Initialize,[string]$Payload,[string]$Signature,[string]$Public)
$ErrorActionPreference='Stop'
$name='DokiShelf.Release.v1'
if(![Security.Cryptography.CngKey]::Exists($name)){
 if(!$Initialize){throw 'Missing DokiShelf release key. Do not silently rotate.'}
 $opt=[Security.Cryptography.CngKeyCreationParameters]::new()
 $opt.ExportPolicy=[Security.Cryptography.CngExportPolicies]::None
 $opt.KeyUsage=[Security.Cryptography.CngKeyUsages]::Signing
 $opt.Parameters.Add([Security.Cryptography.CngProperty]::new('Length',[BitConverter]::GetBytes([int]3072),[Security.Cryptography.CngPropertyOptions]::None))
 $new=[Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::Rsa,$name,$opt)
 $new.Dispose()
}
$key=[Security.Cryptography.CngKey]::Open($name)
$rsa=[Security.Cryptography.RSACng]::new($key)
try{
 if($rsa.KeySize -ne 3072 -or $key.ExportPolicy -ne 0){throw 'Unexpected key policy'}
 $pub=[Convert]::ToBase64String($key.Export([Security.Cryptography.CngKeyBlobFormat]::GenericPublicBlob))
 if($Initialize){[IO.File]::WriteAllText($Public,$pub,[Text.Encoding]::ASCII);return}
 if($pub -cne $Public){throw 'Wrong signing key'}
 $bytes=[IO.File]::ReadAllBytes($Payload)
 $signed=$rsa.SignData($bytes,[Security.Cryptography.HashAlgorithmName]::SHA256,[Security.Cryptography.RSASignaturePadding]::Pss)
 [IO.File]::WriteAllBytes($Signature,$signed)
}finally{$rsa.Dispose();$key.Dispose()}
