# Rendert Ansichten der Tinker auf der Grafikkarte.
# Aufruf: .\run.ps1 A skylounge        (mehrere Ansichten mit Komma, "alle" für alle zehn)
#         .\run.ps1 post                (alle Bilder fürs Web aufbereiten)
param([string]$Variante = "A", [string]$Ansichten = "alle")
Set-Location $PSScriptRoot
$env:BLEND_DIR = Join-Path $PSScriptRoot "speeryachts\modell"
$py = Join-Path $PSScriptRoot ".venv\Scripts\python.exe"
if ($Variante -eq "post") {
    & $py post.py out speeryachts\public\tinker
    exit
}
if ($Ansichten -eq "alle") { $Ansichten = "hero,bridge,aerial,hull,pool,salon,stern,skylounge,night,master" }
& $py render.py -- $Variante $Ansichten 1920 512 ($PSScriptRoot + "\out") enh 2>$null | Select-String -Pattern "warped|RENDERED|Traceback|Error:"
foreach ($n in $Ansichten.Split(",")) {
    & $py -c "from PIL import Image; Image.open(r'out/${Variante}_$n.png').convert('RGB').resize((960,540)).save(r'out/_klein_${Variante}_$n.jpg', quality=88)"
}
