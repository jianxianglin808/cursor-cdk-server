# 生成SSL证书脚本 - 严格按照架构文件.md
# 为Cursor Infinity Server生成自签名SSL证书

Write-Host "======================================" -ForegroundColor Cyan
Write-Host "SSL证书生成 - 架构文件.md标准" -ForegroundColor Cyan
Write-Host "======================================" -ForegroundColor Cyan

# 生成自签名证书
$cert = New-SelfSignedCertificate `
    -Subject "CN=cursor-infinity-server" `
    -DnsName "localhost","127.0.0.1","cursor-infinity-server","*.cursor.sh" `
    -KeyAlgorithm RSA `
    -KeyLength 2048 `
    -NotBefore (Get-Date) `
    -NotAfter (Get-Date).AddYears(10) `
    -CertStoreLocation "cert:\CurrentUser\My" `
    -FriendlyName "Cursor Infinity Server SSL" `
    -KeyExportPolicy Exportable

Write-Host "✅ SSL证书生成成功" -ForegroundColor Green
Write-Host "   证书指纹: $($cert.Thumbprint)" -ForegroundColor Yellow

# 导出为PFX格式（包含私钥）
$pfxPassword = ConvertTo-SecureString -String "cursor-infinity-ssl" -Force -AsPlainText
Export-PfxCertificate -Cert $cert -FilePath "server.pfx" -Password $pfxPassword
Write-Host "✅ PFX证书文件已生成: server.pfx" -ForegroundColor Green

# 导出公钥为CER格式
Export-Certificate -Cert $cert -FilePath "server.crt"
Write-Host "✅ 公钥证书文件已生成: server.crt" -ForegroundColor Green

# 显示证书信息
Write-Host "`n📊 证书信息:" -ForegroundColor Cyan
Write-Host "   主题: $($cert.Subject)" -ForegroundColor White
Write-Host "   DNS名称: localhost, 127.0.0.1, cursor-infinity-server, *.cursor.sh" -ForegroundColor White
Write-Host "   有效期: $($cert.NotBefore) 到 $($cert.NotAfter)" -ForegroundColor White
Write-Host "   密钥长度: 2048位 RSA" -ForegroundColor White
Write-Host "   PFX密码: cursor-infinity-ssl" -ForegroundColor White

Write-Host "`n======================================" -ForegroundColor Cyan
Write-Host "SSL证书生成完成！" -ForegroundColor Green
Write-Host "HTTPS服务器现在可以使用SSL证书" -ForegroundColor Green
Write-Host "======================================" -ForegroundColor Cyan

