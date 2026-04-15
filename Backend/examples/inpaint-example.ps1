param(
    [string]$ImagePath = ".\source-room.png",
    [string]$MaskPath = ".\source-room-mask.png",
    [string]$Prompt = "Replace the masked area with a floating oak vanity, white quartz countertop, and brushed nickel faucet.",
    [string]$ImageSize = "1024x1024",
    [double]$PromptStrength = 0.8,
    [string]$NegativePrompt = "text, watermark, people, blurry"
)

function Convert-FileToDataUrl {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path
    )

    if (-not (Test-Path $Path)) {
        throw "File not found: $Path"
    }

    $extension = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
    $mimeType = switch ($extension) {
        ".png" { "image/png" }
        ".jpg" { "image/jpeg" }
        ".jpeg" { "image/jpeg" }
        ".webp" { "image/webp" }
        default { throw "Unsupported image format: $extension" }
    }

    $bytes = [System.IO.File]::ReadAllBytes((Resolve-Path $Path))
    $base64 = [System.Convert]::ToBase64String($bytes)
    return "data:$mimeType;base64,$base64"
}

$body = @{
    prompt = $Prompt
    imageSize = $ImageSize
    promptStrength = $PromptStrength
    negativePrompt = $NegativePrompt
    image = @{
        dataUrl = Convert-FileToDataUrl -Path $ImagePath
    }
    mask = @{
        dataUrl = Convert-FileToDataUrl -Path $MaskPath
    }
} | ConvertTo-Json -Depth 6

try {
    $response = Invoke-WebRequest -UseBasicParsing -Method Post -ContentType "application/json" -Body $body http://127.0.0.1:5000/api/ai/inpaint -TimeoutSec 180
    $json = $response.Content | ConvertFrom-Json

    Write-Output ("STATUS=" + [int]$response.StatusCode)
    Write-Output ("MODEL=" + $json.modelIdentifier)
    Write-Output ("IMAGE_URL=" + $json.imageUrl)
} catch {
    $webResponse = $_.Exception.Response

    if ($webResponse) {
        Write-Output ("STATUS=" + [int]$webResponse.StatusCode)
        $reader = New-Object System.IO.StreamReader($webResponse.GetResponseStream())
        $content = $reader.ReadToEnd()
        $reader.Close()
        Write-Output $content
    } else {
        Write-Output $_.Exception.Message
    }
}