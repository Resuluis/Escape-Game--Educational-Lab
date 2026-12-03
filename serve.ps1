$listener = New-Object System.Net.HttpListener
$url = "http://127.0.0.1:8091/"
$listener.Prefixes.Add($url)
$listener.Start()
Write-Host "Hell Descent dev server running at $url"
Start-Process $url

$mimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".json" = "application/json"
}

$root = $PSScriptRoot
if (-not $root) { $root = Get-Location }
$rootPath = [System.IO.Path]::GetFullPath($root).TrimEnd('\') + '\'

while ($listener.IsListening) {
    $context = $listener.GetContext()
    $request = $context.Request
    $response = $context.Response

    $path = $request.Url.LocalPath.TrimStart('/').Replace("/", "\")
    if (-not $path) { $path = "index.html" }

    $filePath = [System.IO.Path]::GetFullPath((Join-Path $rootPath $path))

    if ($filePath.StartsWith($rootPath, [System.StringComparison]::OrdinalIgnoreCase) -and (Test-Path $filePath -PathType Leaf)) {
        $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
        $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { "application/octet-stream" }

        $response.ContentType = $contentType
        $response.StatusCode = 200

        $bytes = [System.IO.File]::ReadAllBytes($filePath)
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
        $response.StatusCode = 404
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
        $response.OutputStream.Write($bytes, 0, $bytes.Length)
    }
    $response.Close()
}
