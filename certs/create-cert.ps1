# Create self-signed certificate
$cert = New-SelfSignedCertificate -Subject "CN=localhost" -DnsName "localhost", "127.0.0.1" -KeyAlgorithm RSA -KeyLength 2048 -NotBefore (Get-Date) -NotAfter (Get-Date).AddYears(10) -CertStoreLocation "cert:\CurrentUser\My" -FriendlyName "Cursor Server SSL" -KeyExportPolicy Exportable

# Export to PFX
$pfxPassword = ConvertTo-SecureString -String "cursor-infinity-ssl" -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath "server.pfx" -Password $pfxPassword

Write-Host "Certificate created successfully"
