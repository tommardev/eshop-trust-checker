import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RunBlock {
  lineNumber: number;
  content: string;
}

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Supports 2-segment (owner/repo@sha) and 3+-segment sub-actions (github/codeql-action/init@sha)
export const SHA_PINNED_USES_REGEX =
  /^uses:\s+[\w.-]+\/[\w.-]+(?:\/[\w.-]+)*@[0-9a-f]{40}\s+#\s+v\d+\.\d+\.\d+$/;

export const BLOCK_SCALAR_VALUE_REGEX =
  /^(\s*)(?:-\s+)?[a-zA-Z0-9_-]+:\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/;

export const BLOCK_SCALAR_RUN_REGEX =
  /^(\s*)(?:-\s+)?run:\s*[|>](?:[+-]\d*|\d+[+-]?)?\s*(?:#.*)?$/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resolveRepoPath(relativePath: string): string {
  return path.resolve(REPO_ROOT, relativePath);
}

export function readRepoText(relativePath: string): string {
  return readFileSync(resolveRepoPath(relativePath), 'utf8');
}

export function readRepoJson<T>(relativePath: string): T {
  return JSON.parse(readRepoText(relativePath)) as T;
}

export function splitLines(text: string): string[] {
  return text.split(/\r?\n/);
}

export function leadingSpaces(line: string): number {
  const match = /^ */.exec(line);
  return match ? match[0].length : 0;
}

export function isBlankOrComment(line: string): boolean {
  const trimmed = line.trim();
  return trimmed === '' || trimmed.startsWith('#');
}

export function extractIndentedBlock(lines: string[], indent: number, key: string): string[] {
  const indentPrefix = ' '.repeat(indent);
  const escapedKey = escapeRegExp(key);
  const blockScalarHeaderPattern = new RegExp(
    `^${indentPrefix}${escapedKey}:\\s*[|>](?:[+-]\\d*|\\d+[+-]?)?\\s*(?:#.*)?$`,
  );
  const headerPattern = new RegExp(`^${indentPrefix}${escapedKey}:(?:\\s*(?:#.*)?)?$`);
  const inlinePattern = new RegExp(`^${indentPrefix}${escapedKey}:\\s+(.+)$`);
  const block: string[] = [];
  let capturing = false;
  let blockScalarIndent: number | null = null;

  for (const line of lines) {
    if (!capturing) {
      if (blockScalarHeaderPattern.test(line)) {
        capturing = true;
        blockScalarIndent = indent;
        block.push(line);
      } else if (headerPattern.test(line)) {
        capturing = true;
        block.push(line);
      } else if (inlinePattern.test(line)) {
        block.push(line);
        break;
      }
      continue;
    }

    const trimmed = line.trim();
    if (blockScalarIndent !== null) {
      if (trimmed !== '' && leadingSpaces(line) <= blockScalarIndent) {
        blockScalarIndent = null;
      } else {
        block.push(line);
        continue;
      }
    }

    if (trimmed !== '' && !trimmed.startsWith('#') && leadingSpaces(line) <= indent) {
      break;
    }

    const blockScalarMatch = BLOCK_SCALAR_VALUE_REGEX.exec(line);
    if (blockScalarMatch) {
      blockScalarIndent = blockScalarMatch[1].length;
    }

    block.push(line);
  }

  return block;
}

export function extractJobs(lines: string[]): Map<string, string[]> {
  const jobsBlock = extractIndentedBlock(lines, 0, 'jobs');
  const jobs = new Map<string, string[]>();
  let currentJobId: string | null = null;
  let currentJobLines: string[] = [];
  let blockScalarIndent: number | null = null;

  for (const line of jobsBlock.slice(1)) {
    const trimmed = line.trim();
    if (blockScalarIndent !== null) {
      if (trimmed !== '' && leadingSpaces(line) <= blockScalarIndent) {
        blockScalarIndent = null;
      } else {
        if (currentJobId !== null) {
          currentJobLines.push(line);
        }
        continue;
      }
    }

    const jobMatch = /^  ([a-zA-Z0-9_-]+):(?:\s*(?:#.*)?)?$/.exec(line);
    if (jobMatch) {
      if (currentJobId !== null) {
        jobs.set(currentJobId, currentJobLines);
      }
      currentJobId = jobMatch[1];
      currentJobLines = [line];
      continue;
    }

    const blockScalarMatch = BLOCK_SCALAR_VALUE_REGEX.exec(line);
    if (blockScalarMatch) {
      blockScalarIndent = blockScalarMatch[1].length;
    }

    if (currentJobId !== null) {
      currentJobLines.push(line);
    }
  }

  if (currentJobId !== null) {
    jobs.set(currentJobId, currentJobLines);
  }

  return jobs;
}

export function extractJobSteps(jobLines: string[]): string[][] {
  const stepsBlock = extractIndentedBlock(jobLines, 4, 'steps');
  const steps: string[][] = [];
  let currentStep: string[] | null = null;
  let blockScalarIndent: number | null = null;

  for (const line of stepsBlock.slice(1)) {
    const trimmed = line.trim();
    if (blockScalarIndent !== null) {
      if (trimmed !== '' && leadingSpaces(line) <= blockScalarIndent) {
        blockScalarIndent = null;
      } else {
        if (currentStep !== null) {
          currentStep.push(line);
        }
        continue;
      }
    }

    if (/^      -\s+/.test(line)) {
      if (currentStep !== null) {
        steps.push(currentStep);
      }
      currentStep = [line];
      continue;
    }

    const blockScalarMatch = BLOCK_SCALAR_VALUE_REGEX.exec(line);
    if (blockScalarMatch) {
      blockScalarIndent = blockScalarMatch[1].length;
    }

    if (currentStep !== null) {
      currentStep.push(line);
    }
  }

  if (currentStep !== null) {
    steps.push(currentStep);
  }

  return steps;
}

export function extractUsesLines(lines: string[]): string[] {
  const usesLines: string[] = [];
  let blockScalarIndent: number | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (blockScalarIndent !== null) {
      if (trimmed !== '' && leadingSpaces(line) <= blockScalarIndent) {
        blockScalarIndent = null;
      } else {
        continue;
      }
    }

    if (isBlankOrComment(line)) {
      continue;
    }

    const blockScalarMatch = BLOCK_SCALAR_VALUE_REGEX.exec(line);
    if (blockScalarMatch) {
      blockScalarIndent = blockScalarMatch[1].length;
      continue;
    }

    if (/^\s*(?:-\s+)?uses:/.test(line)) {
      usesLines.push(trimmed.replace(/^-\s+/, ''));
    }
  }

  return usesLines;
}

export function extractRunBlocks(lines: string[]): RunBlock[] {
  const blocks: RunBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (isBlankOrComment(line)) {
      i += 1;
      continue;
    }

    const blockScalarMatch = BLOCK_SCALAR_RUN_REGEX.exec(line);
    if (blockScalarMatch) {
      const runIndent = blockScalarMatch[1].length;
      const startLine = i + 1;
      const bodyLines: string[] = [];
      i += 1;

      while (i < lines.length) {
        const bodyLine = lines[i];
        if (bodyLine.trim() === '') {
          bodyLines.push(bodyLine);
          i += 1;
          continue;
        }
        if (leadingSpaces(bodyLine) <= runIndent) {
          break;
        }
        bodyLines.push(bodyLine);
        i += 1;
      }

      blocks.push({
        lineNumber: startLine,
        content: bodyLines.join('\n'),
      });
      continue;
    }

    const singleLineMatch = /^\s*(?:-\s+)?run:\s*(.+)$/.exec(line);
    if (singleLineMatch) {
      blocks.push({
        lineNumber: i + 1,
        content: singleLineMatch[1],
      });
    }

    i += 1;
  }

  return blocks;
}

export function hasMainBranchTarget(triggerBlock: string[]): boolean {
  const branchesBlock = extractIndentedBlock(triggerBlock, 4, 'branches');
  if (branchesBlock.length === 0) {
    return false;
  }

  return branchesBlock.some(
    (line) =>
      /^\s*-\s*['"]?main['"]?\s*(?:#.*)?$/.test(line) ||
      /^\s*branches:\s*\[\s*['"]?main['"]?\s*\]\s*(?:#.*)?$/.test(line),
  );
}

export function extractEmbeddedNodeScript(
  workflowText: string,
  jobId: string,
  stepId: string,
): string {
  const lines = splitLines(workflowText);
  const jobs = extractJobs(lines);
  const targetJob = jobs.get(jobId);
  assert.ok(targetJob, `Expected ${jobId} job to exist`);

  const steps = extractJobSteps(targetJob);
  const idPattern = new RegExp(`^\\s+(?:-\\s+)?id:\\s*${escapeRegExp(stepId)}\\s*(?:#.*)?$`);
  const targetStep = steps.find((step) => step.some((line) => idPattern.test(line)));
  assert.ok(targetStep, `Expected ${stepId} step to exist in ${jobId} job`);

  const runBlocks = extractRunBlocks(targetStep);
  assert.strictEqual(runBlocks.length, 1, `Expected ${stepId} step to have 1 run: block`);

  const runLines = splitLines(runBlocks[0].content);
  const startIdx = runLines.findIndex((line) =>
    /^\s*node(?:\s+--input-type=module)?\s+<<\s*'EOF'\s*$/.test(line),
  );
  assert.notStrictEqual(
    startIdx,
    -1,
    `Expected node [--input-type=module] <<'EOF' in ${stepId} run block`,
  );

  const endIdx = runLines.findIndex(
    (line, index) => index > startIdx && /^\s*EOF\s*$/.test(line),
  );
  assert.notStrictEqual(endIdx, -1, `Expected closing EOF in ${stepId} run block`);

  const rawBodyLines = runLines.slice(startIdx + 1, endIdx);
  const nonEmptyIndents = rawBodyLines
    .filter((line) => line.trim() !== '')
    .map((line) => leadingSpaces(line));
  const commonIndent = nonEmptyIndents.length > 0 ? Math.min(...nonEmptyIndents) : 0;

  return rawBodyLines
    .map((line) => (line.length >= commonIndent ? line.slice(commonIndent) : line))
    .join('\n');
}
