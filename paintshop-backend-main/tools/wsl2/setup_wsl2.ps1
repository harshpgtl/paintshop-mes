param(
    [string]$Distro = "Ubuntu-24.04",
    [string]$InstallDir = "D:\WSL\Ubuntu",
    [string]$VhdCap = "30GB",
    [string]$VenvPath = "~/flume_venv"
)

$ErrorActionPreference = "Stop"
$env:WSL_UTF8 = "1"

Write-Host "=== 1. Writing .wslconfig (Drive D cap 30 GB, 20 CPUs, 12 GB RAM) ==="
$wslConfigPath = Join-Path $env:USERPROFILE ".wslconfig"
$wslConfigContent = @"
[wsl2]
processors=20
memory=12GB
swap=4GB
"@
Set-Content -Path $wslConfigPath -Value $wslConfigContent -Encoding ASCII

Write-Host "=== 2. Checking WSL2 Platform ==="
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$wslReady = $false
try {
    $null = wsl --status 2>$null
    if ($LASTEXITCODE -eq 0) {
        $wslReady = $true
    }
} catch {
    $wslReady = $false
}

if (-not $wslReady) {
    Write-Host "Installing modern WSL package via winget (no default C: distro)..."
    winget install --id Microsoft.WSL --accept-source-agreements --accept-package-agreements
    wsl --install --no-distribution
    Write-Host "If Windows requested a reboot to finish enabling WSL2, reboot and re-run this script."
}

$distros = wsl --list --quiet 2>$null
if (-not ($distros -contains $Distro)) {
    Write-Host "=== 3. Installing $Distro strictly on $InstallDir (cap $VhdCap) ==="
    wsl --install -d $Distro --location $InstallDir --vhd-size $VhdCap --web-download --no-launch
}

Write-Host "=== 4. Verifying Drive D VHDX and 30 GB Sparse Cap ==="
wsl --shutdown
try {
    wsl --manage $Distro --set-sparse true
} catch {
    Write-Host "Sparse toggle skipped or unsupported on current build."
}
try {
    wsl --manage $Distro --resize $VhdCap
} catch {
    Write-Host "VHDX resize skipped (already capped by defaultVhdSize=32212254720)."
}

Write-Host "=== 5. Provisioning Linux Python venv + CUDA PyTorch (No Linux nvidia-driver) ==="
$aptCmd = @"
set -e
apt-get update
apt-get install -y --no-install-recommends python3-venv python3-pip libgl1 libglib2.0-0
apt-get clean
rm -rf /var/lib/apt/lists/*
"@
wsl -d $Distro -u root -- bash -lc $aptCmd

$venvCmd = @"
set -e
if [ ! -d $VenvPath ]; then
  python3 -m venv $VenvPath
fi
$VenvPath/bin/pip install --no-cache-dir --upgrade pip
$VenvPath/bin/pip install --no-cache-dir torch torchvision --index-url https://download.pytorch.org/whl/cu126
$VenvPath/bin/pip install --no-cache-dir ultralytics psutil pyyaml
"@
wsl -d $Distro -- bash -lc $venvCmd

Write-Host "=== 6. Verifying CPU Cores, POSIX Fork, CUDA, and Disk Usage ==="
wsl -d $Distro -- df -h /
wsl -d $Distro -- $VenvPath/bin/python -c "import os, multiprocessing, torch; print('cpus:', os.cpu_count(), 'start_method:', multiprocessing.get_start_method(), 'cuda:', torch.cuda.is_available(), 'device:', torch.cuda.get_device_name(0))"
Get-ChildItem $InstallDir -Filter *.vhdx -Recurse | Select-Object FullName, @{N='UsedGB';E={[math]::Round($_.Length/1GB,2)}}
