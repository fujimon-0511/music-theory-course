param(
    [Parameter(Mandatory = $true)]
    [string]$ScriptPath,

    [Parameter(Mandatory = $true)]
    [string]$OutDir,

    [string]$FramesDir = "",

    [int]$Rate = 0,

    [string]$Voice = "Microsoft Haruka Desktop"
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $ScriptPath)) {
    [Console]::Error.WriteLine("原稿 JSON が見つかりません: $ScriptPath")
    exit 1
}

$rawJson = [System.IO.File]::ReadAllText($ScriptPath, [System.Text.Encoding]::UTF8)
$scriptObj = $rawJson | ConvertFrom-Json
if ($null -eq $scriptObj -or $null -eq $scriptObj.slides) {
    [Console]::Error.WriteLine("原稿 JSON に slides 配列がありません: $ScriptPath")
    exit 1
}
$slides = @($scriptObj.slides)

$listSlides = $null
if ($FramesDir -ne "") {
    $listPath = Join-Path $FramesDir "list.json"
    if (-not (Test-Path -LiteralPath $listPath)) {
        [Console]::Error.WriteLine("list.json が見つかりません: $listPath")
        exit 1
    }
    $listObj = [System.IO.File]::ReadAllText($listPath, [System.Text.Encoding]::UTF8) | ConvertFrom-Json
    $listSlides = @($listObj.slides)
    if ($slides.Count -ne $listSlides.Count) {
        [Console]::Error.WriteLine("スライド枚数不一致: 原稿=$($slides.Count), スライド=$($listSlides.Count) ($ScriptPath)")
        exit 1
    }
}

New-Item -ItemType Directory -Path $OutDir -Force | Out-Null

Add-Type -AssemblyName System.Speech
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

function Write-SilenceWav {
    param(
        [string]$Path,
        [double]$Seconds = 0.2,
        [int]$SampleRate = 22050
    )
    $numSamples = [int][Math]::Max(1, [Math]::Round($SampleRate * $Seconds))
    $dataBytes = $numSamples * 2
    $fs = [System.IO.File]::Open($Path, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    $bw = New-Object System.IO.BinaryWriter($fs)
    try {
        $bw.Write([System.Text.Encoding]::ASCII.GetBytes("RIFF"))
        $bw.Write([int](36 + $dataBytes))
        $bw.Write([System.Text.Encoding]::ASCII.GetBytes("WAVE"))
        $bw.Write([System.Text.Encoding]::ASCII.GetBytes("fmt "))
        $bw.Write([int]16)
        $bw.Write([int16]1)
        $bw.Write([int16]1)
        $bw.Write([int]$SampleRate)
        $bw.Write([int]($SampleRate * 2))
        $bw.Write([int16]2)
        $bw.Write([int16]16)
        $bw.Write([System.Text.Encoding]::ASCII.GetBytes("data"))
        $bw.Write([int]$dataBytes)
        $bw.Write((New-Object byte[] $dataBytes))
    } finally {
        $bw.Dispose()
        $fs.Dispose()
    }
}

try {
    $installed = @($synth.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name })
    if ($installed -notcontains $Voice) {
        [Console]::Error.WriteLine("音声が見つかりません: $Voice (利用可能: $($installed -join ', '))")
        exit 1
    }

    $synth.SelectVoice($Voice)
    $synth.Rate = $Rate
    $fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(
        22050,
        [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
        [System.Speech.AudioFormat.AudioChannel]::Mono
    )

    $segments = New-Object System.Collections.Generic.List[string]

    for ($i = 0; $i -lt $slides.Count; $i++) {
        $num = "{0:D3}" -f ($i + 1)
        $text = [string]$slides[$i]
        $meta = if ($null -ne $listSlides) { $listSlides[$i] } else { $null }
        $baseImg = if ($null -ne $meta -and $meta.image) { [string]$meta.image } else { "$num.png" }

        if ($text.Contains("|||")) {
            $parts = $text -split '\|\|\|', 2
            $qText = $parts[0].Trim()
            $aText = $parts[1].Trim()

            $qWav = "$num-q.wav"
            $qPath = Join-Path $OutDir $qWav
            if ([string]::IsNullOrWhiteSpace($qText)) {
                Write-SilenceWav -Path $qPath -Seconds 0.2
            } else {
                $synth.SetOutputToWaveFile($qPath, $fmt)
                $synth.Speak($qText)
                $synth.SetOutputToNull()
            }
            $segments.Add("$num-q`t$baseImg`t$qWav`t2.0")

            $ansImg = "$num-a.png"
            if ($null -ne $meta) {
                if ($meta.answerImage) {
                    $ansImg = [string]$meta.answerImage
                } else {
                    [Console]::Error.WriteLine("[WARN] スライド #$($i + 1) に答え表示画像がないため $baseImg を使用します")
                    $ansImg = $baseImg
                }
            }

            $aWav = "$num-a.wav"
            $aPath = Join-Path $OutDir $aWav
            if ([string]::IsNullOrWhiteSpace($aText)) {
                Write-SilenceWav -Path $aPath -Seconds 0.2
            } else {
                $synth.SetOutputToWaveFile($aPath, $fmt)
                $synth.Speak($aText)
                $synth.SetOutputToNull()
            }
            $segments.Add("$num-a`t$ansImg`t$aWav`t0.8")
        } else {
            $body = $text.Trim()
            $wavName = "$num.wav"
            $wavPath = Join-Path $OutDir $wavName
            if ([string]::IsNullOrWhiteSpace($body)) {
                Write-SilenceWav -Path $wavPath -Seconds 0.2
            } else {
                $synth.SetOutputToWaveFile($wavPath, $fmt)
                $synth.Speak($body)
                $synth.SetOutputToNull()
            }
            $segments.Add("$num`t$baseImg`t$wavName`t0.8")
        }
    }

    $tsvPath = Join-Path $OutDir "segments.tsv"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($tsvPath, ($segments -join "`n") + "`n", $utf8NoBom)

    Write-Host "tts: $($slides.Count)スライド / $($segments.Count)区切り -> $OutDir"
} finally {
    $synth.Dispose()
}
