[CmdletBinding()]
param(
    [ValidateSet('up', 'down', 'status', 'verify', 'init')]
    [string]$Action = 'up'
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)

function New-JudgeSecret {
    $bytes = New-Object byte[] 48
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    return [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
}

if (!(Test-Path -LiteralPath .env.judge0)) {
    $values = foreach ($name in 'DB_PASSWORD', 'REDIS_PASSWORD', 'SECRET', 'TOKEN') {
        'QR_JUDGE_' + $name + '=' + (New-JudgeSecret)
    }
    New-Item -ItemType File -Path .env.judge0 -Value (($values -join "`n") + "`n") -ErrorAction Stop | Out-Null
    Write-Host 'Created private Judge0 credentials in .env.judge0'
}
if ($Action -eq 'init') { return }
if (!(Test-Path -LiteralPath .env)) { throw 'Create the app .env file as described in README.md first.' }
$files = @('--env-file', '.env', '--env-file', '.env.judge0', '-f', 'compose.yaml', '-f', 'compose.judge0.yaml')
function Invoke-JudgeCompose {
    & docker compose @files @args
    if ($LASTEXITCODE -ne 0) { throw 'Judge0 Compose command failed. See docs/judge0.md for recovery steps.' }
}

switch ($Action) {
    'up' {
        # Verify actual execution before replacing a running QuantRounds API.
        Invoke-JudgeCompose up -d --build --wait --wait-timeout 240 judge0-workers
        Invoke-JudgeCompose exec -T judge0 ruby /api/qr-verify.rb
        # Avoid running the Java and Next.js compilers at the same time.
        Invoke-JudgeCompose build api
        Invoke-JudgeCompose build web
        Invoke-JudgeCompose up -d --no-build --wait --wait-timeout 240 web
        $ready = $false
        for ($attempt = 0; $attempt -lt 45; $attempt++) {
            try {
                $health = Invoke-RestMethod -Uri 'http://127.0.0.1:3000/api/health' -TimeoutSec 4 -MaximumRedirection 0
                if ($health.status -eq 'UP') { $ready = $true; break }
            } catch {
                # Spring may still be applying the database migration.
            }
            Start-Sleep -Seconds 2
        }
        if (!$ready) { throw 'The QuantRounds API did not become healthy. Check docker compose logs api.' }
        Invoke-JudgeCompose --profile wasm stop grader
        Write-Host 'QuantRounds is ready at http://127.0.0.1:3000 with native Judge0 grading.'
    }
    'verify' { Invoke-JudgeCompose exec -T judge0 ruby /api/qr-verify.rb }
    'status' { Invoke-JudgeCompose ps }
    'down' { Invoke-JudgeCompose --profile wasm down }
}
