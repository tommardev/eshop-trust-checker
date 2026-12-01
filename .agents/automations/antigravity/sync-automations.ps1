#Requires -Version 7.0

[CmdletBinding()]
param(
    [string]$TargetDir = (Join-Path $HOME '.gemini' 'config' 'sidecars'),
    [string]$ConfigPath = (Join-Path $HOME '.gemini' 'config' 'config.json'),
    [string]$RepoPath = '',
    [string]$LanguageServerExe = '',
    [string]$Sidecar1Model = 'gemini-4-neon-high',
    [string]$Sidecar2Model = 'gemini-4-neon-medium',
    [string]$Sidecar3Model = 'gemini-4-neon-high',
    [string]$CronZone = 'Europe/Vilnius',
    [switch]$SkipEnableInConfig
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

function Write-Utf8NoBom {
    param(
        [Parameter(Mandatory = $true)]
        [string]$Path,
        [Parameter(Mandatory = $true)]
        [string]$Content
    )

    $fullPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Path)
    $parent = Split-Path -Path $fullPath -Parent
    if (-not [string]::IsNullOrWhiteSpace($parent) -and -not (Test-Path -LiteralPath $parent)) {
        New-Item -ItemType Directory -Path $parent -Force | Out-Null
    }

    [System.IO.File]::WriteAllText($fullPath, $Content, [System.Text.UTF8Encoding]::new($false))
}

function Expand-TemplatePlaceholders {
    param(
        [AllowNull()]
        $Node,
        [Parameter(Mandatory = $true)]
        [hashtable]$Replacements
    )

    if ($null -eq $Node) {
        return $null
    }

    if ($Node -is [string]) {
        $result = $Node
        foreach ($key in $Replacements.Keys) {
            $result = $result.Replace($key, [string]$Replacements[$key])
        }
        if ($result -match '\$\{(REPO_PATH|LANGUAGE_SERVER_EXE|MODEL|CRON)\}') {
            throw "Unexpanded placeholder found after rendering: $($Matches[0])"
        }
        return $result
    }

    if ($Node -is [System.Collections.IDictionary]) {
        $copy = [ordered]@{}
        foreach ($key in $Node.Keys) {
            $copy[$key] = Expand-TemplatePlaceholders -Node $Node[$key] -Replacements $Replacements
        }
        return $copy
    }

    if ($Node -is [System.Collections.IList]) {
        $items = [System.Collections.Generic.List[object]]::new()
        foreach ($item in $Node) {
            $expanded = Expand-TemplatePlaceholders -Node $item -Replacements $Replacements
            $items.Add($expanded)
        }
        return ,$items.ToArray()
    }

    if ($Node -is [pscustomobject]) {
        $copy = [ordered]@{}
        foreach ($prop in $Node.PSObject.Properties) {
            $copy[$prop.Name] = Expand-TemplatePlaceholders -Node $prop.Value -Replacements $Replacements
        }
        return [pscustomobject]$copy
    }

    return $Node
}

function Resolve-NormalizedRepoPath {
    param([string]$InputRepoPath)

    $rawPath = if ([string]::IsNullOrWhiteSpace($InputRepoPath)) {
        (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..' '..' '..')).Path
    } else {
        $InputRepoPath
    }

    $normalized = ($rawPath -replace '\\', '/').TrimEnd('/')
    if ($normalized -match '^([A-Z]):/') {
        $normalized = $Matches[1].ToLowerInvariant() + $normalized.Substring(1)
    }

    return $normalized
}

function Resolve-LanguageServerExe {
    param([string]$InputExe)

    if (-not [string]::IsNullOrWhiteSpace($InputExe)) {
        return $InputExe
    }

    if (-not [string]::IsNullOrWhiteSpace($env:ANTIGRAVITY_LANGUAGE_SERVER_EXE)) {
        return $env:ANTIGRAVITY_LANGUAGE_SERVER_EXE
    }

    if (-not [string]::IsNullOrWhiteSpace($env:LOCALAPPDATA)) {
        $localAppCandidate = Join-Path $env:LOCALAPPDATA 'Programs' 'Antigravity' 'resources' 'bin' 'language_server.exe'
        if (Test-Path -LiteralPath $localAppCandidate) {
            return $localAppCandidate
        }
    }

    if (-not [string]::IsNullOrWhiteSpace($HOME)) {
        $homeCandidate = Join-Path $HOME 'AppData' 'Local' 'Programs' 'Antigravity' 'resources' 'bin' 'language_server.exe'
        if (Test-Path -LiteralPath $homeCandidate) {
            return $homeCandidate
        }
    }

    throw 'Unable to locate Antigravity language_server.exe automatically. Pass -LanguageServerExe <path> or set the ANTIGRAVITY_LANGUAGE_SERVER_EXE environment variable.'
}

$normalizedRepoPath = Resolve-NormalizedRepoPath -InputRepoPath $RepoPath
$resolvedLanguageServerExe = Resolve-LanguageServerExe -InputExe $LanguageServerExe

$automations = @(
    @{
        Id    = 'github-issue-implementation-plan-generator'
        Model = $Sidecar1Model
        Cron  = "CRON_TZ=$CronZone 10 * * * *"
    },
    @{
        Id    = 'plan-ready-issue-implementer'
        Model = $Sidecar2Model
        Cron  = "CRON_TZ=$CronZone 30 * * * *"
    },
    @{
        Id    = 'pr-review-and-fix'
        Model = $Sidecar3Model
        Cron  = "CRON_TZ=$CronZone 50 * * * *"
    }
)

# 1. Timestamped backup outside $TargetDir before overwriting any existing files
$TargetDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TargetDir)
$targetParent = Split-Path -Path $TargetDir -Parent
if ([string]::IsNullOrWhiteSpace($targetParent)) {
    $targetParent = (Get-Location).Path
}
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $targetParent 'sidecars-backups' $timestamp
$backedUpAny = $false

foreach ($auto in $automations) {
    $existingSidecar = Join-Path $TargetDir $auto.Id 'sidecar.json'
    if (Test-Path -LiteralPath $existingSidecar) {
        $destDir = Join-Path $backupRoot $auto.Id
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
        Copy-Item -LiteralPath $existingSidecar -Destination (Join-Path $destDir 'sidecar.json') -Force
        $backedUpAny = $true
    }
}

if (-not $SkipEnableInConfig -and (Test-Path -LiteralPath $ConfigPath)) {
    New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
    Copy-Item -LiteralPath $ConfigPath -Destination (Join-Path $backupRoot 'config.json') -Force
    $backedUpAny = $true
}

if ($backedUpAny) {
    Write-Output "Backup created at: $backupRoot"
}

# 2. Render and validate each sidecar template
foreach ($auto in $automations) {
    $templatePath = Join-Path $PSScriptRoot $auto.Id 'sidecar.template.json'
    if (-not (Test-Path -LiteralPath $templatePath)) {
        throw "Missing automation template: $templatePath"
    }

    $templateObj = Get-Content -LiteralPath $templatePath -Raw | ConvertFrom-Json
    $replacements = @{
        '${REPO_PATH}'           = $normalizedRepoPath
        '${LANGUAGE_SERVER_EXE}' = $resolvedLanguageServerExe
        '${MODEL}'               = $auto.Model
        '${CRON}'                = $auto.Cron
    }

    $renderedObj = Expand-TemplatePlaceholders -Node $templateObj -Replacements $replacements
    $renderedJson = ($renderedObj | ConvertTo-Json -Depth 10) + "`n"

    $destPath = Join-Path $TargetDir $auto.Id 'sidecar.json'
    Write-Utf8NoBom -Path $destPath -Content $renderedJson

    # Re-read and validate rendered JSON
    $null = Get-Content -LiteralPath $destPath -Raw | ConvertFrom-Json
    Write-Output "Synced and validated: $destPath"
}

# 3. Enable sidecars in config.json while preserving/inheriting local projectId
if (-not $SkipEnableInConfig) {
    $config = if (Test-Path -LiteralPath $ConfigPath) {
        Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json -AsHashtable
    } else {
        @{ sidecars = @{} }
    }

    if ($null -eq $config -or -not ($config -is [System.Collections.IDictionary])) {
        $config = @{ sidecars = @{} }
    }

    if (-not $config.Contains('sidecars') -or -not ($config['sidecars'] -is [System.Collections.IDictionary])) {
        $config['sidecars'] = @{}
    }

    $sidecarsMap = $config['sidecars']
    $inheritedProjectId = ''

    foreach ($sourceId in ($automations | ForEach-Object { $_.Id })) {
        if ($sidecarsMap.Contains($sourceId) -and ($sidecarsMap[$sourceId] -is [System.Collections.IDictionary])) {
            $entry = $sidecarsMap[$sourceId]
            if ($entry.Contains('projectId') -and -not [string]::IsNullOrWhiteSpace([string]$entry['projectId'])) {
                $inheritedProjectId = [string]$entry['projectId']
                break
            }
        }
    }

    $missingProjectIds = [System.Collections.Generic.List[string]]::new()

    foreach ($auto in $automations) {
        $id = $auto.Id
        if (-not $sidecarsMap.Contains($id) -or -not ($sidecarsMap[$id] -is [System.Collections.IDictionary])) {
            $sidecarsMap[$id] = @{}
        }

        $entry = $sidecarsMap[$id]
        $entry['enabled'] = $true

        $hasProjectId = $entry.Contains('projectId') -and -not [string]::IsNullOrWhiteSpace([string]$entry['projectId'])
        if (-not $hasProjectId -and -not [string]::IsNullOrWhiteSpace($inheritedProjectId)) {
            $entry['projectId'] = $inheritedProjectId
            $hasProjectId = $true
        }

        if (-not $hasProjectId) {
            $missingProjectIds.Add($id)
        }
    }

    $configJson = ($config | ConvertTo-Json -Depth 10) + "`n"
    Write-Utf8NoBom -Path $ConfigPath -Content $configJson

    # Re-read and validate config.json
    $null = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    Write-Output "Updated and validated: $ConfigPath"

    if ($missingProjectIds.Count -gt 0) {
        Write-Warning ("The following enabled sidecars do not yet have a projectId bound: " + ($missingProjectIds -join ', ') + ". Open the Antigravity Automations UI once to bind this project.")
    }
}
