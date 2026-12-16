$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$scenes = Get-Content -Raw 'artifacts/demo/scenes.json' | ConvertFrom-Json
$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer
$speaker.Rate = -1
for ($i = 0; $i -lt $scenes.Count; $i++) {
  $name = 'artifacts/demo/{0:D2}.wav' -f $i
  $speaker.SetOutputToWaveFile((Join-Path (Get-Location) $name))
  $speaker.Speak([string]$scenes[$i].voice)
  $speaker.SetOutputToNull()
}
$speaker.Dispose()
