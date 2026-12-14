[Console]::OutputEncoding = [Text.Encoding]::GetEncoding(936)
# 检查站点里所有本地链接与图片是否存在（改完东西跑一遍）
$root = Split-Path -Parent $PSScriptRoot
$pages = Get-ChildItem $root -Recurse -Filter *.html
$bad = @()
foreach ($p in $pages) {
  $html = [IO.File]::ReadAllText($p.FullName)
  foreach ($m in [regex]::Matches($html, '(?:href|src)="([^"#:]+)"')) {
    $u = $m.Groups[1].Value
    if ($u -match '^(https?:|mailto:|data:|javascript:)') { continue }
    $target = [IO.Path]::GetFullPath((Join-Path $p.DirectoryName $u))
    if (-not $target.StartsWith($root)) { continue }
    if (-not (Test-Path $target)) { $bad += "$($p.FullName.Substring($root.Length+1)) -> $u" }
  }
}
if ($bad.Count -eq 0) { Write-Host "所有本地链接均存在 OK" -ForegroundColor Green }
else { Write-Host "缺失 $($bad.Count) 处:" -ForegroundColor Red; $bad | ForEach-Object { "  $_" } }