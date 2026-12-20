#Requires -Version 7.0

[CmdletBinding()]
param(
    [string]$TargetDir = (Join-Path $HOME '.gemini' 'config' 'sidecars'),
    [string]$ConfigPath = (Join-Path $HOME '.gemini' 'config' 'config.json'),
    [string]$RepoPath = '',
    [string]$PlannerModel = 'gemini-4-neon-high',
    [string]$ImplementerModel = 'gemini-4-neon-high',
    [string]$ReviewerModel = 'gemini-4-carbon-high',
    [string]$CronZone = 'Europe/Vilnius',
    [switch]$DisableAll,
    [switch]$SkipConfigSync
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
        if ($result -match '\$\{(REPO_PATH|MODEL|CRON)\}') {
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

$normalizedRepoPath = Resolve-NormalizedRepoPath -InputRepoPath $RepoPath

$automations = @(
    @{
        Id    = 'automation-issue-planner'
        Model = $PlannerModel
        Cron  = "CRON_TZ=$CronZone 10 * * * *"
    },
    @{
        Id    = 'automation-issue-implementer'
        Model = $ImplementerModel
        Cron  = "CRON_TZ=$CronZone 30 * * * *"
    },
    @{
        Id    = 'automation-pr-review-and-fix'
        Model = $ReviewerModel
        Cron  = "CRON_TZ=$CronZone 50 * * * *"
    }
)

# 1. Timestamped backup outside $TargetDir before overwriting any existing runtime files
$TargetDir = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($TargetDir)
$ConfigPath = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ConfigPath)
$targetParent = Split-Path -Path $TargetDir -Parent
if ([string]::IsNullOrWhiteSpace($targetParent)) {
    $targetParent = (Get-Location).Path
}
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$backupRoot = Join-Path $targetParent 'automations-backups' $timestamp
$backedUpAny = $false

foreach ($auto in $automations) {
    $existingRuntimeConfig = Join-Path $TargetDir $auto.Id 'sidecar.json'
    if (Test-Path -LiteralPath $existingRuntimeConfig) {
        $destDir = Join-Path $backupRoot $auto.Id
        New-Item -ItemType Directory -Path $destDir -Force | Out-Null
        Copy-Item -LiteralPath $existingRuntimeConfig -Destination (Join-Path $destDir 'sidecar.json') -Force
        $backedUpAny = $true
    }
}

if (-not $SkipConfigSync -and (Test-Path -LiteralPath $ConfigPath)) {
    New-Item -ItemType Directory -Path $backupRoot -Force | Out-Null
    Copy-Item -LiteralPath $ConfigPath -Destination (Join-Path $backupRoot 'config.json') -Force
    $backedUpAny = $true
}

if ($backedUpAny) {
    Write-Output "Backup created at: $backupRoot"
}

# 2. Render and validate each automation template (writing Antigravity runtime sidecar.json)
foreach ($auto in $automations) {
    $templatePath = Join-Path $PSScriptRoot $auto.Id 'automation.template.json'
    if (-not (Test-Path -LiteralPath $templatePath)) {
        throw "Missing automation template: $templatePath"
    }

    $templateObj = Get-Content -LiteralPath $templatePath -Raw | ConvertFrom-Json
    $replacements = @{
        '${REPO_PATH}' = $normalizedRepoPath
        '${MODEL}'     = $auto.Model
        '${CRON}'      = $auto.Cron
    }

    $renderedObj = Expand-TemplatePlaceholders -Node $templateObj -Replacements $replacements
    $renderedJson = ($renderedObj | ConvertTo-Json -Depth 10) + "`n"

    $destPath = Join-Path $TargetDir $auto.Id 'sidecar.json'
    Write-Utf8NoBom -Path $destPath -Content $renderedJson

    # Re-read and validate rendered JSON
    $null = Get-Content -LiteralPath $destPath -Raw | ConvertFrom-Json
    Write-Output "Synced and validated: $destPath"
}

# 3. Sync automations in config.json while preserving existing enabled state (default disabled) and inheriting projectId
$summaryRows = [System.Collections.Generic.List[pscustomobject]]::new()

if (-not $SkipConfigSync) {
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
    $currentIds = @($automations | ForEach-Object { $_.Id })

    foreach ($sourceId in $currentIds) {
        if ($sidecarsMap.Contains($sourceId) -and ($sidecarsMap[$sourceId] -is [System.Collections.IDictionary])) {
            $sourceEntry = $sidecarsMap[$sourceId]
            if ($sourceEntry.Contains('projectId') -and -not [string]::IsNullOrWhiteSpace([string]$sourceEntry['projectId'])) {
                $inheritedProjectId = [string]$sourceEntry['projectId']
                break
            }
        }
    }

    if ([string]::IsNullOrWhiteSpace($inheritedProjectId) -and $sidecarsMap.Count -gt 0) {
        $remainingKeys = @($sidecarsMap.Keys | Where-Object { $currentIds -notcontains $_ } | Sort-Object)
        foreach ($sourceId in $remainingKeys) {
            $sourceEntry = $sidecarsMap[$sourceId]
            if ($sourceEntry -is [System.Collections.IDictionary]) {
                if ($sourceEntry.Contains('projectId') -and -not [string]::IsNullOrWhiteSpace([string]$sourceEntry['projectId'])) {
                    $inheritedProjectId = [string]$sourceEntry['projectId']
                    break
                }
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
        if ($DisableAll) {
            $entry['enabled'] = $false
        } elseif (-not ($entry.Contains('enabled') -and ($entry['enabled'] -is [bool]))) {
            $entry['enabled'] = $false
        }

        $hasProjectId = $entry.Contains('projectId') -and -not [string]::IsNullOrWhiteSpace([string]$entry['projectId'])
        if (-not $hasProjectId -and -not [string]::IsNullOrWhiteSpace($inheritedProjectId)) {
            $entry['projectId'] = $inheritedProjectId
            $hasProjectId = $true
        }

        if (-not $hasProjectId) {
            $missingProjectIds.Add($id)
        }

        $summaryRows.Add([pscustomobject]@{
            Id        = $id
            Model     = $auto.Model
            Enabled   = if ([bool]$entry['enabled']) { 'true' } else { 'false' }
            ProjectId = if ($hasProjectId) { 'bound' } else { 'unbound' }
        })
    }

    $configJson = ($config | ConvertTo-Json -Depth 10) + "`n"
    Write-Utf8NoBom -Path $ConfigPath -Content $configJson

    # Re-read and validate config.json
    $null = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    Write-Output "Updated and validated: $ConfigPath"

    if ($missingProjectIds.Count -gt 0) {
        Write-Warning ("The following synced automations do not yet have a projectId bound: " + ($missingProjectIds -join ', ') + ". Open the Antigravity Automations UI once to bind this project.")
    }
} else {
    foreach ($auto in $automations) {
        $summaryRows.Add([pscustomobject]@{
            Id        = $auto.Id
            Model     = $auto.Model
            Enabled   = 'skipped'
            ProjectId = 'skipped'
        })
    }
}

Write-Output ''
Write-Output 'Automation Sync Summary:'
foreach ($row in $summaryRows) {
    Write-Output ("  - {0} | model={1} | enabled={2} | projectId={3}" -f $row.Id, $row.Model, $row.Enabled, $row.ProjectId)
}
