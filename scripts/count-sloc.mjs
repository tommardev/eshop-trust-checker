import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** @type {readonly string[]} */
export const BADGE_FILENAMES = Object.freeze([
  'loc.json',
  'loc-app.json',
  'loc-tests.json',
  'loc-ci-config.json',
  'loc-docs-agents.json',
  'agent-skills.json',
  'agentic-layer.json',
]);

/** @type {ReadonlySet<string>} */
export const EXCLUDED_EXACT_FILES = new Set([
  'package-lock.json',
  'skills-lock.json',
  'LICENSE',
  'pnpm-lock.yaml',
  'yarn.lock',
]);

export const BINARY_OR_MINIFIED_REGEX =
  /(?:\.min\.(?:js|css)|\.(?:png|jpe?g|gif|webp|ico|woff2?|ttf|eot|pdf|zip|gz|tar|mp4|webm|svgz))$/i;

export const WORKFLOW_FILE_REGEX = /^\.github\/workflows\/[^/]+\.ya?ml$/i;

const TEST_DIR_REGEX = /^tests\//;
const SRC_TESTS_DIR_REGEX = /^src\/(?:.+\/)?__tests__\//;
const SRC_TEST_FILE_REGEX = /^src\/.+\.(?:test|spec)\.[cm]?[jt]sx?$/i;
const SRC_DIR_REGEX = /^src\//;
const SRC_DATA_DIR_REGEX = /^src\/data\//;
const DOCS_AGENTS_DIR_REGEX = /^(?:docs|\.agents|\.claude|\.gemini)\//;
const MARKDOWN_EXT_REGEX = /\.md$/i;

const AGENT_FILE_REGEX = /^\.agents\/agents\/[^/]+\.md$/i;
const COMMAND_FILE_REGEX = /^\.agents\/commands\/[^/]+\.md$/i;
const DOC_HELPER_FILE_REGEX = /^docs\/agents\/[^/]+\.md$/i;
const AUTOMATION_TEMPLATE_REGEX = /^\.agents\/automations\/.+automation\.template\.json$/i;
const PLAN_FILE_REGEX = /^\.agents\/plans\/issue-\d+-.*\.md$/i;

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'new',
  'yield',
  'await',
  'else',
  'do',
]);

const REGEX_PRECEDING_PUNCTUATION = new Set([
  '=',
  '(',
  '[',
  '{',
  ',',
  ';',
  ':',
  '?',
  '!',
  '&',
  '|',
  '^',
  '~',
  '+',
  '-',
  '*',
  '%',
  '<',
  '>',
]);

const WALK_SKIP_DIR_NAMES = new Set([
  '.git',
  'node_modules',
  '.next',
  'worktrees',
  'coverage',
  'dist',
  'out',
]);

const WALK_SKIP_REL_DIRS = new Set([
  '.agents/skills',
  '.agents/scratch',
  '.claude/skills',
]);

/**
 * @typedef {'app' | 'tests' | 'ciConfig' | 'docsAgents' | 'excluded'} FileCategory
 */

/**
 * @typedef {Object} StripJsLikeOptions
 * @property {boolean} [allowJsx]
 * @property {boolean} [allowLineComments]
 * @property {boolean} [allowRegex]
 */

/**
 * @typedef {Object} StripHashOptions
 * @property {boolean} [allowPowerShellBlock]
 */

/**
 * @typedef {Object} SlocCount
 * @property {number} sloc
 * @property {number} totalLines
 */

/**
 * @typedef {Object} RatioResult
 * @property {number} ratio
 * @property {string} label
 */

/**
 * @typedef {Object} AgenticLayerInput
 * @property {string[]} [files]
 * @property {string | null} [skillsLockContent]
 */

/**
 * @typedef {Object} AgenticLayerMetrics
 * @property {number} pinnedSkills
 * @property {number} agents
 * @property {number} commands
 * @property {number} docHelpers
 * @property {number} automations
 * @property {number} plans
 */

/**
 * @typedef {Object} ExcludedEntry
 * @property {string} path
 * @property {number} totalLines
 */

/**
 * @typedef {Object} CodeMetrics
 * @property {number} sloc
 * @property {number} files
 * @property {number} testToAppRatio
 * @property {string} testToAppRatioLabel
 */

/**
 * @typedef {Object} CategoryCodeBucket
 * @property {number} sloc
 * @property {number} totalLines
 * @property {number} files
 */

/**
 * @typedef {Object} CategoryCiConfigBucket
 * @property {number} lines
 * @property {number} totalLines
 * @property {number} files
 * @property {number} workflows
 */

/**
 * @typedef {Object} CategoryDocsAgentsBucket
 * @property {number} lines
 * @property {number} totalLines
 * @property {number} files
 */

/**
 * @typedef {Object} ExcludedMetrics
 * @property {number} files
 * @property {number} totalLines
 * @property {ExcludedEntry[]} entries
 */

/**
 * @typedef {Object} MetricsReport
 * @property {1} schemaVersion
 * @property {CodeMetrics} code
 * @property {{ app: CategoryCodeBucket, tests: CategoryCodeBucket, ciConfig: CategoryCiConfigBucket, docsAgents: CategoryDocsAgentsBucket }} categories
 * @property {AgenticLayerMetrics} agenticLayer
 * @property {ExcludedMetrics} excluded
 */

/**
 * @typedef {Object} ShieldsEndpointBadge
 * @property {1} schemaVersion
 * @property {string} label
 * @property {string} message
 * @property {string} color
 */

/**
 * @typedef {Object} ListRepoFilesOptions
 * @property {boolean} [useGit]
 */

/**
 * @typedef {Object} ComputeMetricsOptions
 * @property {string} [repoRoot]
 * @property {string[]} [files]
 * @property {Map<string, string> | Record<string, string>} [fileContents]
 * @property {boolean} [useGit]
 */

/**
 * Normalizes a repository-relative file path to POSIX forward slashes without
 * leading `./` segments or surrounding whitespace.
 *
 * @param {string} filePath
 * @returns {string}
 */
export function normalizeRelPath(filePath) {
  return String(filePath ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^(?:\.\/)+/, '');
}

/**
 * Classifies a repository-relative file path into one of five non-overlapping
 * metrics categories.
 *
 * @param {string} filePath
 * @returns {FileCategory}
 */
export function classifyFile(filePath) {
  const rel = normalizeRelPath(filePath);

  if (EXCLUDED_EXACT_FILES.has(rel) || BINARY_OR_MINIFIED_REGEX.test(rel)) {
    return 'excluded';
  }

  if (
    TEST_DIR_REGEX.test(rel) ||
    SRC_TESTS_DIR_REGEX.test(rel) ||
    SRC_TEST_FILE_REGEX.test(rel)
  ) {
    return 'tests';
  }

  if (SRC_DIR_REGEX.test(rel) && !SRC_DATA_DIR_REGEX.test(rel)) {
    return 'app';
  }

  if (
    DOCS_AGENTS_DIR_REGEX.test(rel) ||
    rel === '.github/copilot-instructions.md' ||
    MARKDOWN_EXT_REGEX.test(rel)
  ) {
    return 'docsAgents';
  }

  return 'ciConfig';
}

/**
 * Normalizes line endings to LF (`\n`).
 *
 * @param {string} source
 * @returns {string}
 */
function normalizeNewlines(source) {
  return String(source ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

/**
 * Deterministic character-by-character comment stripper for JS, TS, JSX, TSX,
 * and CSS sources. Preserves all newline characters so line boundaries remain
 * exact while avoiding false positives inside strings, template literals, and
 * regular expression literals.
 *
 * @param {string} source
 * @param {StripJsLikeOptions} [options]
 * @returns {string}
 */
export function stripJsLikeComments(source, options = {}) {
  const {
    allowJsx = false,
    allowLineComments = true,
    allowRegex = true,
  } = options;

  const text = normalizeNewlines(source);
  const len = text.length;
  let out = '';
  let i = 0;
  let canStartRegex = true;
  /** @type {'code' | 'template'} */
  let state = 'code';
  /** @type {number[]} */
  const templateBraceStack = [];

  while (i < len) {
    const ch = text[i];

    if (state === 'template') {
      if (ch === '\\' && i + 1 < len) {
        out += ch + text[i + 1];
        i += 2;
        continue;
      }
      if (ch === '`') {
        out += ch;
        i += 1;
        state = 'code';
        canStartRegex = false;
        continue;
      }
      if (ch === '$' && text[i + 1] === '{') {
        out += '${';
        i += 2;
        templateBraceStack.push(0);
        state = 'code';
        canStartRegex = true;
        continue;
      }
      out += ch;
      i += 1;
      continue;
    }

    // Whitespace preserves regex context.
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\f' || ch === '\v') {
      out += ch;
      i += 1;
      continue;
    }

    // JSX comment blocks: {/* ... */} (and multi-comment / line-comment variants inside braces).
    if (allowJsx && ch === '{') {
      let j = i + 1;
      let sawComment = false;
      let newlines = '';
      while (j < len) {
        const c = text[j];
        if (c === ' ' || c === '\t' || c === '\f' || c === '\v') {
          j += 1;
          continue;
        }
        if (c === '\n') {
          newlines += '\n';
          j += 1;
          continue;
        }
        if (c === '/' && text[j + 1] === '*') {
          sawComment = true;
          j += 2;
          while (j < len && !(text[j] === '*' && text[j + 1] === '/')) {
            if (text[j] === '\n') {
              newlines += '\n';
            }
            j += 1;
          }
          if (j < len) {
            j += 2;
          }
          continue;
        }
        if (allowLineComments && c === '/' && text[j + 1] === '/') {
          sawComment = true;
          j += 2;
          while (j < len && text[j] !== '\n') {
            j += 1;
          }
          continue;
        }
        break;
      }

      if (sawComment && j < len && text[j] === '}') {
        out += newlines;
        i = j + 1;
        continue;
      }
    }

    // Single-line comment // ...
    if (allowLineComments && ch === '/' && text[i + 1] === '/') {
      i += 2;
      while (i < len && text[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < len && !(text[i] === '*' && text[i + 1] === '/')) {
        if (text[i] === '\n') {
          out += '\n';
        }
        i += 1;
      }
      if (i < len) {
        i += 2;
      }
      continue;
    }

    // Single- or double-quoted string literal.
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += quote;
      i += 1;
      while (i < len) {
        const sc = text[i];
        if (sc === '\\' && i + 1 < len) {
          out += sc + text[i + 1];
          i += 2;
          continue;
        }
        if (sc === '\n') {
          break;
        }
        out += sc;
        i += 1;
        if (sc === quote) {
          break;
        }
      }
      canStartRegex = false;
      continue;
    }

    // Template literal `...` (only when regex/JS-like syntax is enabled; CSS has no template literals).
    if (allowRegex && ch === '`') {
      out += ch;
      i += 1;
      state = 'template';
      continue;
    }

    // Regex literal /.../flags when in regex-starting position.
    if (allowRegex && ch === '/' && canStartRegex) {
      out += '/';
      i += 1;
      let inCharClass = false;
      while (i < len) {
        const rc = text[i];
        if (rc === '\n') {
          break;
        }
        if (rc === '\\' && i + 1 < len && text[i + 1] !== '\n') {
          out += rc + text[i + 1];
          i += 2;
          continue;
        }
        if (rc === '[') {
          inCharClass = true;
          out += rc;
          i += 1;
          continue;
        }
        if (rc === ']' && inCharClass) {
          inCharClass = false;
          out += rc;
          i += 1;
          continue;
        }
        out += rc;
        i += 1;
        if (rc === '/' && !inCharClass) {
          break;
        }
      }
      while (i < len && /[a-z]/i.test(text[i])) {
        out += text[i];
        i += 1;
      }
      canStartRegex = false;
      continue;
    }

    // Track template expression brace nesting.
    if (ch === '{') {
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1] += 1;
      }
      out += ch;
      i += 1;
      canStartRegex = true;
      continue;
    }

    if (ch === '}') {
      out += ch;
      i += 1;
      if (templateBraceStack.length > 0) {
        const top = templateBraceStack[templateBraceStack.length - 1];
        if (top === 0) {
          templateBraceStack.pop();
          state = 'template';
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] = top - 1;
      }
      canStartRegex = false;
      continue;
    }

    // Identifiers and keywords.
    if (/[A-Za-z_$]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < len && /[A-Za-z0-9_$]/.test(text[i])) {
        i += 1;
      }
      const word = text.slice(start, i);
      out += word;
      canStartRegex = REGEX_PRECEDING_KEYWORDS.has(word);
      continue;
    }

    // Numeric literals.
    if (/[0-9]/.test(ch)) {
      const start = i;
      i += 1;
      while (i < len && /[0-9A-Za-z_.]/.test(text[i])) {
        i += 1;
      }
      out += text.slice(start, i);
      canStartRegex = false;
      continue;
    }

    // Increment / decrement operators cannot precede a regex literal.
    if ((ch === '+' || ch === '-') && text[i + 1] === ch) {
      out += ch + ch;
      i += 2;
      canStartRegex = false;
      continue;
    }

    // JSX closing tags (`</tag>`, `</>`) must not trigger regex parsing on `/`.
    if (allowJsx && ch === '<' && text[i + 1] === '/') {
      out += '</';
      i += 2;
      canStartRegex = false;
      continue;
    }

    // Division `/` or other operators/punctuation.
    out += ch;
    i += 1;
    if (ch === '/' || REGEX_PRECEDING_PUNCTUATION.has(ch)) {
      canStartRegex = true;
    } else if (ch === ')' || ch === ']' || ch === '.') {
      canStartRegex = false;
    }
  }

  return out;
}

/**
 * Strips `#` line comments (and optional PowerShell `<# ... #>` block
 * comments) while preserving `#` inside single- and double-quoted strings.
 *
 * @param {string} source
 * @param {StripHashOptions} [options]
 * @returns {string}
 */
export function stripHashComments(source, options = {}) {
  const { allowPowerShellBlock = false } = options;
  const text = normalizeNewlines(source);
  const len = text.length;
  let out = '';
  let i = 0;

  while (i < len) {
    const ch = text[i];

    // Single-quoted string (supports doubled '' escape for YAML and PowerShell).
    if (ch === "'") {
      out += ch;
      i += 1;
      while (i < len) {
        const sc = text[i];
        if (sc === "'" && text[i + 1] === "'") {
          out += "''";
          i += 2;
          continue;
        }
        out += sc;
        i += 1;
        if (sc === "'") {
          break;
        }
      }
      continue;
    }

    // Double-quoted string (supports \ escape and PowerShell ` escape).
    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < len) {
        const sc = text[i];
        if ((sc === '\\' || (allowPowerShellBlock && sc === '`')) && i + 1 < len) {
          out += sc + text[i + 1];
          i += 2;
          continue;
        }
        out += sc;
        i += 1;
        if (sc === '"') {
          break;
        }
      }
      continue;
    }

    // PowerShell multi-line block comment <# ... #>
    if (allowPowerShellBlock && ch === '<' && text[i + 1] === '#') {
      i += 2;
      while (i < len && !(text[i] === '#' && text[i + 1] === '>')) {
        if (text[i] === '\n') {
          out += '\n';
        }
        i += 1;
      }
      if (i < len) {
        i += 2;
      }
      continue;
    }

    // Unquoted # comment to end of line.
    if (ch === '#') {
      i += 1;
      while (i < len && text[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

/**
 * Dispatches comment stripping according to file extension or basename.
 * Markdown, JSON, and unrecognized text formats are returned unmodified (with
 * normalized LF line endings) so headings and structured keys remain intact.
 *
 * @param {string} source
 * @param {string} filePath
 * @returns {string}
 */
export function stripComments(source, filePath) {
  const normalized = normalizeRelPath(filePath);
  const base = path.posix.basename(normalized).toLowerCase();
  const ext = path.posix.extname(base);

  if (ext === '.tsx' || ext === '.jsx') {
    return stripJsLikeComments(source, {
      allowJsx: true,
      allowLineComments: true,
      allowRegex: true,
    });
  }

  if (
    ext === '.ts' ||
    ext === '.mts' ||
    ext === '.cts' ||
    ext === '.js' ||
    ext === '.mjs' ||
    ext === '.cjs'
  ) {
    return stripJsLikeComments(source, {
      allowJsx: false,
      allowLineComments: true,
      allowRegex: true,
    });
  }

  if (ext === '.css') {
    return stripJsLikeComments(source, {
      allowJsx: false,
      allowLineComments: false,
      allowRegex: false,
    });
  }

  if (ext === '.ps1') {
    return stripHashComments(source, { allowPowerShellBlock: true });
  }

  if (
    ext === '.yml' ||
    ext === '.yaml' ||
    ext === '.sh' ||
    base === '.gitignore' ||
    base === '.gitattributes' ||
    base === '.env.example' ||
    base === 'commit-msg'
  ) {
    return stripHashComments(source, { allowPowerShellBlock: false });
  }

  return normalizeNewlines(source);
}

/**
 * Counts source lines of code (non-blank after comment stripping) and total
 * raw lines (ignoring a single trailing newline).
 *
 * @param {string} source
 * @param {string} filePath
 * @returns {SlocCount}
 */
export function countSloc(source, filePath) {
  const normalizedSource = normalizeNewlines(source);
  if (normalizedSource.length === 0) {
    return { sloc: 0, totalLines: 0 };
  }

  const rawLines = normalizedSource.split('\n');
  const totalLines = normalizedSource.endsWith('\n')
    ? rawLines.length - 1
    : rawLines.length;

  const stripped = stripComments(normalizedSource, filePath);
  let sloc = 0;
  for (const line of stripped.split('\n')) {
    if (line.trim().length > 0) {
      sloc += 1;
    }
  }

  return { sloc, totalLines };
}

/**
 * Formats a non-negative integer into a compact human-readable badge string
 * (`999`, `2.9k`, `1.2M`).
 *
 * @param {number} value
 * @returns {string}
 */
export function formatCompactNumber(value) {
  const n = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  if (n < 1000) {
    return String(n);
  }
  if (n < 1_000_000) {
    return `${(n / 1000).toFixed(1)}k`;
  }
  return `${(n / 1_000_000).toFixed(1)}M`;
}

/**
 * Computes numeric and display Test-to-App SLOC ratio.
 *
 * @param {number} testsSloc
 * @param {number} appSloc
 * @returns {RatioResult}
 */
export function formatRatio(testsSloc, appSloc) {
  const raw = appSloc > 0 ? testsSloc / appSloc : 0;
  return {
    ratio: Number(raw.toFixed(2)),
    label: `${raw.toFixed(1)}x`,
  };
}

/**
 * Counts live Agentic Layer components from repository file paths and optional
 * `skills-lock.json` content.
 *
 * @param {AgenticLayerInput} [input]
 * @returns {AgenticLayerMetrics}
 */
export function countAgenticLayer(input = {}) {
  const { files = [], skillsLockContent = null } = input;

  let pinnedSkills = 0;
  if (typeof skillsLockContent === 'string' && skillsLockContent.trim().length > 0) {
    try {
      const parsed = JSON.parse(skillsLockContent);
      if (
        parsed &&
        typeof parsed === 'object' &&
        parsed.skills &&
        typeof parsed.skills === 'object' &&
        !Array.isArray(parsed.skills)
      ) {
        pinnedSkills = Object.keys(parsed.skills).length;
      }
    } catch {
      pinnedSkills = 0;
    }
  }

  let agents = 0;
  let commands = 0;
  let docHelpers = 0;
  let automations = 0;
  let plans = 0;

  for (const rawFile of files) {
    const rel = normalizeRelPath(rawFile);
    if (AGENT_FILE_REGEX.test(rel)) {
      agents += 1;
    }
    if (COMMAND_FILE_REGEX.test(rel)) {
      commands += 1;
    }
    if (DOC_HELPER_FILE_REGEX.test(rel)) {
      docHelpers += 1;
    }
    if (AUTOMATION_TEMPLATE_REGEX.test(rel)) {
      automations += 1;
    }
    if (PLAN_FILE_REGEX.test(rel)) {
      plans += 1;
    }
  }

  return {
    pinnedSkills,
    agents,
    commands,
    docHelpers,
    automations,
    plans,
  };
}

/**
 * Recursively walks `rootDir` collecting normalized repo-relative file paths
 * while skipping build outputs, git internals, and external skill checkouts.
 *
 * @param {string} rootDir
 * @param {string} currentDir
 * @param {string[]} acc
 */
function walkDirectory(rootDir, currentDir, acc) {
  const entries = readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === '.git') {
      continue;
    }

    const fullPath = path.join(currentDir, entry.name);
    const relPath = normalizeRelPath(path.relative(rootDir, fullPath));

    if (entry.isDirectory()) {
      if (WALK_SKIP_DIR_NAMES.has(entry.name) || WALK_SKIP_REL_DIRS.has(relPath)) {
        continue;
      }
      walkDirectory(rootDir, fullPath, acc);
    } else if (entry.isFile()) {
      acc.push(relPath);
    }
  }
}

/**
 * Lists repository files deterministically using `git ls-files -z` (default)
 * or recursive filesystem walk when `useGit` is `false`.
 *
 * @param {string} repoRoot
 * @param {ListRepoFilesOptions} [options]
 * @returns {string[]}
 */
export function listRepoFiles(repoRoot, options = {}) {
  const { useGit = true } = options;

  if (useGit) {
    const output = execFileSync('git', ['ls-files', '-z'], {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });
    return output
      .split('\0')
      .filter((entry) => entry.length > 0)
      .map(normalizeRelPath)
      .sort((a, b) => a.localeCompare(b, 'en'));
  }

  /** @type {string[]} */
  const collected = [];
  walkDirectory(repoRoot, repoRoot, collected);
  return collected.sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * Computes deterministic repository SLOC, config/docs, agentic-layer, and
 * excluded-file metrics. Contains zero volatile timestamps.
 *
 * @param {ComputeMetricsOptions} [options]
 * @returns {MetricsReport}
 */
export function computeMetrics(options = {}) {
  const {
    repoRoot = process.cwd(),
    files,
    fileContents,
    useGit = true,
  } = options;

  /** @type {Map<string, string> | null} */
  let contentMap = null;
  if (fileContents instanceof Map) {
    contentMap = new Map();
    for (const [k, v] of fileContents.entries()) {
      contentMap.set(normalizeRelPath(k), v);
    }
  } else if (fileContents && typeof fileContents === 'object') {
    contentMap = new Map();
    for (const [k, v] of Object.entries(fileContents)) {
      contentMap.set(normalizeRelPath(k), v);
    }
  }

  /** @type {string[]} */
  let repoFiles;
  if (Array.isArray(files)) {
    repoFiles = files.map(normalizeRelPath).sort((a, b) => a.localeCompare(b, 'en'));
  } else if (contentMap !== null) {
    repoFiles = [...contentMap.keys()].sort((a, b) => a.localeCompare(b, 'en'));
  } else {
    repoFiles = listRepoFiles(repoRoot, { useGit });
  }

  /**
   * @param {string} relPath
   * @returns {string | null}
   */
  const readContent = (relPath) => {
    if (contentMap !== null) {
      return contentMap.has(relPath) ? (contentMap.get(relPath) ?? null) : null;
    }
    const absPath = path.resolve(repoRoot, relPath);
    if (!existsSync(absPath)) {
      return null;
    }
    return readFileSync(absPath, 'utf8');
  };

  /** @type {CategoryCodeBucket} */
  const app = { sloc: 0, totalLines: 0, files: 0 };
  /** @type {CategoryCodeBucket} */
  const tests = { sloc: 0, totalLines: 0, files: 0 };
  /** @type {CategoryCiConfigBucket} */
  const ciConfig = { lines: 0, totalLines: 0, files: 0, workflows: 0 };
  /** @type {CategoryDocsAgentsBucket} */
  const docsAgents = { lines: 0, totalLines: 0, files: 0 };
  /** @type {ExcludedMetrics} */
  const excluded = { files: 0, totalLines: 0, entries: [] };

  for (const relPath of repoFiles) {
    const content = readContent(relPath);
    if (content === null) {
      continue;
    }

    const category = classifyFile(relPath);
    const { sloc, totalLines } = countSloc(content, relPath);

    if (category === 'excluded') {
      excluded.files += 1;
      excluded.totalLines += totalLines;
      excluded.entries.push({ path: relPath, totalLines });
    } else if (category === 'app') {
      app.sloc += sloc;
      app.totalLines += totalLines;
      app.files += 1;
    } else if (category === 'tests') {
      tests.sloc += sloc;
      tests.totalLines += totalLines;
      tests.files += 1;
    } else if (category === 'docsAgents') {
      docsAgents.lines += sloc;
      docsAgents.totalLines += totalLines;
      docsAgents.files += 1;
    } else {
      ciConfig.lines += sloc;
      ciConfig.totalLines += totalLines;
      ciConfig.files += 1;
      if (WORKFLOW_FILE_REGEX.test(relPath)) {
        ciConfig.workflows += 1;
      }
    }
  }

  excluded.entries.sort((a, b) => a.path.localeCompare(b.path, 'en'));

  const totalCodeSloc = app.sloc + tests.sloc;
  const totalCodeFiles = app.files + tests.files;
  const { ratio: testToAppRatio, label: testToAppRatioLabel } = formatRatio(
    tests.sloc,
    app.sloc,
  );

  const skillsLockContent = readContent('skills-lock.json');
  const agenticLayer = countAgenticLayer({
    files: repoFiles,
    skillsLockContent,
  });

  return {
    schemaVersion: 1,
    code: {
      sloc: totalCodeSloc,
      files: totalCodeFiles,
      testToAppRatio,
      testToAppRatioLabel,
    },
    categories: {
      app,
      tests,
      ciConfig,
      docsAgents,
    },
    agenticLayer,
    excluded,
  };
}

/**
 * Builds the 7 Shields.io Endpoint Schema v1 badge JSON payloads from a
 * computed metrics report.
 *
 * @param {MetricsReport} metrics
 * @returns {Record<string, ShieldsEndpointBadge>}
 */
export function buildBadgePayloads(metrics) {
  const { code, categories, agenticLayer } = metrics;
  const { app, tests, ciConfig, docsAgents } = categories;
  const compact = formatCompactNumber;

  const testsColor =
    code.testToAppRatio >= 1
      ? '16a34a'
      : code.testToAppRatio >= 0.5
        ? 'ca8a04'
        : 'dc2626';

  return {
    'loc.json': {
      schemaVersion: 1,
      label: 'Code SLOC',
      message: `${compact(code.sloc)} (${compact(app.sloc)} app · ${compact(tests.sloc)} tests)`,
      color: '2563eb',
    },
    'loc-app.json': {
      schemaVersion: 1,
      label: 'App Code',
      message: `${compact(app.sloc)} SLOC · ${app.files} files`,
      color: '0ea5e9',
    },
    'loc-tests.json': {
      schemaVersion: 1,
      label: 'Tests',
      message: `${compact(tests.sloc)} SLOC (${code.testToAppRatioLabel}) · ${tests.files} files`,
      color: testsColor,
    },
    'loc-ci-config.json': {
      schemaVersion: 1,
      label: 'CI & Config',
      message: `${compact(ciConfig.lines)} lines · ${ciConfig.workflows} workflows`,
      color: '64748b',
    },
    'loc-docs-agents.json': {
      schemaVersion: 1,
      label: 'Docs & Agent Rules',
      message: `${compact(docsAgents.lines)} lines · ${docsAgents.files} files`,
      color: '8b5cf6',
    },
    'agent-skills.json': {
      schemaVersion: 1,
      label: 'Agent Skills',
      message: `${agenticLayer.pinnedSkills} pinned`,
      color: '7c3aed',
    },
    'agentic-layer.json': {
      schemaVersion: 1,
      label: 'Agentic Layer',
      message: `${agenticLayer.pinnedSkills} skills · ${agenticLayer.agents} agents · ${agenticLayer.commands} cmds · ${agenticLayer.docHelpers} helpers`,
      color: '7c3aed',
    },
  };
}

/**
 * Writes `metrics.json` and all 7 Shields.io endpoint JSON files to `outDir`.
 *
 * @param {string} outDir
 * @param {MetricsReport} metrics
 * @returns {string[]}
 */
export function writeBadgesDirectory(outDir, metrics) {
  mkdirSync(outDir, { recursive: true });
  const payloads = buildBadgePayloads(metrics);

  /** @type {string[]} */
  const written = [];

  const metricsPath = path.join(outDir, 'metrics.json');
  writeFileSync(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
  written.push('metrics.json');

  for (const filename of BADGE_FILENAMES) {
    const payload = payloads[filename];
    const targetPath = path.join(outDir, filename);
    writeFileSync(targetPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    written.push(filename);
  }

  return written;
}

/**
 * Formats an integer with US thousands separators for readable Markdown tables.
 *
 * @param {number} value
 * @returns {string}
 */
function formatInt(value) {
  return Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : '0';
}

/**
 * Renders a concise, scannable Markdown summary of the computed metrics,
 * Agentic Layer counts, and explicitly excluded generated/vendor files.
 *
 * @param {MetricsReport} metrics
 * @returns {string}
 */
export function renderMarkdownSummary(metrics) {
  const { code, categories, agenticLayer, excluded } = metrics;
  const { app, tests, ciConfig, docsAgents } = categories;

  const lines = [
    '### Codebase & Agentic Metrics',
    '',
    '| Category | Lines / SLOC | Files | Notes |',
    '| --- | ---: | ---: | --- |',
    `| App Code | ${formatInt(app.sloc)} SLOC | ${formatInt(app.files)} | \`src/\` excluding tests & \`src/data/\` |`,
    `| Tests | ${formatInt(tests.sloc)} SLOC | ${formatInt(tests.files)} | Test-to-App ratio: **${code.testToAppRatioLabel}** |`,
    `| **Code SLOC Total** | **${formatInt(code.sloc)} SLOC** | **${formatInt(code.files)}** | App + Tests (comments & blank lines excluded) |`,
    `| CI & Config | ${formatInt(ciConfig.lines)} lines | ${formatInt(ciConfig.files)} | Includes **${formatInt(ciConfig.workflows)}** GitHub Actions workflows |`,
    `| Docs & Agent Rules | ${formatInt(docsAgents.lines)} lines | ${formatInt(docsAgents.files)} | \`AGENTS.md\`, \`docs/\`, \`.agents/\`, \`*.md\` |`,
    '',
    '#### Agentic Layer',
    '',
    `- **Pinned Agent Skills (\`skills-lock.json\`):** ${formatInt(agenticLayer.pinnedSkills)}`,
    `- **Subagents (\`.agents/agents/\`):** ${formatInt(agenticLayer.agents)}`,
    `- **Commands (\`.agents/commands/\`):** ${formatInt(agenticLayer.commands)}`,
    `- **Doc Helpers (\`docs/agents/\`):** ${formatInt(agenticLayer.docHelpers)}`,
    `- **Automation Templates (\`.agents/automations/\`):** ${formatInt(agenticLayer.automations)}`,
    `- **Implementation Plans (\`.agents/plans/\`):** ${formatInt(agenticLayer.plans)}`,
    '',
    '#### Excluded Generated / Vendor Files',
    '',
    'The following generated, lockfile, license, or binary/minified files are reported for transparency and are **never counted in SLOC or category totals**:',
    '',
  ];

  if (excluded.entries.length === 0) {
    lines.push('- None');
  } else {
    for (const entry of excluded.entries) {
      lines.push(`- \`${entry.path}\`: ${formatInt(entry.totalLines)} raw lines`);
    }
    lines.push(
      `- **Total excluded:** ${formatInt(excluded.files)} files (${formatInt(excluded.totalLines)} raw lines)`,
    );
  }

  lines.push('');
  return lines.join('\n');
}

const CLI_USAGE = [
  'Usage: node scripts/count-sloc.mjs [options]',
  '',
  'Options:',
  '  --json                      Print deterministic metrics JSON to stdout',
  '  --write-badges <dir>        Write metrics.json and 7 Shields.io badge JSON files',
  '  --markdown-summary <file>   Write Markdown breakdown summary to a file',
  '  --json-out <file>           Write deterministic metrics JSON to a file',
  '  --root <dir>                Repository root directory (default: current working directory)',
  '  --no-git                    Walk filesystem instead of running git ls-files -z',
  '  --help, -h                  Show this help message',
].join('\n');

/**
 * @typedef {Object} ParsedCliArgs
 * @property {boolean} json
 * @property {string | null} writeBadgesDir
 * @property {string | null} markdownSummaryPath
 * @property {string | null} jsonOutPath
 * @property {string} rootDir
 * @property {boolean} useGit
 * @property {boolean} help
 * @property {string | null} error
 */

/**
 * Parses CLI arguments for `scripts/count-sloc.mjs`.
 *
 * @param {string[]} argv
 * @returns {ParsedCliArgs}
 */
function parseCliArgs(argv) {
  let json = false;
  /** @type {string | null} */
  let writeBadgesDir = null;
  /** @type {string | null} */
  let markdownSummaryPath = null;
  /** @type {string | null} */
  let jsonOutPath = null;
  let rootDir = process.cwd();
  let useGit = true;
  let help = false;

  /**
   * @param {string} flag
   * @param {number} idx
   * @returns {string | null}
   */
  const readValue = (flag, idx) => {
    const next = argv[idx + 1];
    if (!next || next.startsWith('-')) {
      return null;
    }
    return next;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--json') {
      json = true;
    } else if (arg === '--no-git') {
      useGit = false;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--write-badges') {
      const value = readValue(arg, i);
      if (!value) {
        return {
          json,
          writeBadgesDir,
          markdownSummaryPath,
          jsonOutPath,
          rootDir,
          useGit,
          help,
          error: 'Missing directory path after --write-badges.',
        };
      }
      writeBadgesDir = value;
      i += 1;
    } else if (arg === '--markdown-summary') {
      const value = readValue(arg, i);
      if (!value) {
        return {
          json,
          writeBadgesDir,
          markdownSummaryPath,
          jsonOutPath,
          rootDir,
          useGit,
          help,
          error: 'Missing file path after --markdown-summary.',
        };
      }
      markdownSummaryPath = value;
      i += 1;
    } else if (arg === '--json-out') {
      const value = readValue(arg, i);
      if (!value) {
        return {
          json,
          writeBadgesDir,
          markdownSummaryPath,
          jsonOutPath,
          rootDir,
          useGit,
          help,
          error: 'Missing file path after --json-out.',
        };
      }
      jsonOutPath = value;
      i += 1;
    } else if (arg === '--root') {
      const value = readValue(arg, i);
      if (!value) {
        return {
          json,
          writeBadgesDir,
          markdownSummaryPath,
          jsonOutPath,
          rootDir,
          useGit,
          help,
          error: 'Missing directory path after --root.',
        };
      }
      rootDir = value;
      i += 1;
    } else if (arg.startsWith('-')) {
      return {
        json,
        writeBadgesDir,
        markdownSummaryPath,
        jsonOutPath,
        rootDir,
        useGit,
        help,
        error: `Unknown option: ${arg}`,
      };
    } else {
      return {
        json,
        writeBadgesDir,
        markdownSummaryPath,
        jsonOutPath,
        rootDir,
        useGit,
        help,
        error: `Unexpected positional argument: ${arg}`,
      };
    }
  }

  return {
    json,
    writeBadgesDir,
    markdownSummaryPath,
    jsonOutPath,
    rootDir,
    useGit,
    help,
    error: null,
  };
}

/**
 * Executes the SLOC & Agentic Metrics CLI and returns an exit code (`0` on
 * success, `1` on invalid arguments or I/O failure).
 *
 * @param {string[]} [argv]
 * @returns {number}
 */
export function runCli(argv = process.argv.slice(2)) {
  const parsed = parseCliArgs(argv);
  if (parsed.error) {
    process.stderr.write(`${parsed.error}\n\n${CLI_USAGE}\n`);
    return 1;
  }

  if (parsed.help) {
    process.stdout.write(`${CLI_USAGE}\n`);
    return 0;
  }

  const resolvedRoot = path.resolve(parsed.rootDir);

  /** @type {MetricsReport} */
  let metrics;
  try {
    metrics = computeMetrics({
      repoRoot: resolvedRoot,
      useGit: parsed.useGit,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Failed to compute metrics for "${resolvedRoot}": ${reason}\n`);
    return 1;
  }

  const jsonOutput = `${JSON.stringify(metrics, null, 2)}\n`;
  const markdownOutput = renderMarkdownSummary(metrics);

  try {
    if (parsed.writeBadgesDir !== null) {
      writeBadgesDirectory(path.resolve(parsed.writeBadgesDir), metrics);
    }
    if (parsed.markdownSummaryPath !== null) {
      const target = path.resolve(parsed.markdownSummaryPath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, markdownOutput, 'utf8');
    }
    if (parsed.jsonOutPath !== null) {
      const target = path.resolve(parsed.jsonOutPath);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, jsonOutput, 'utf8');
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Failed to write output artifacts: ${reason}\n`);
    return 1;
  }

  if (parsed.json) {
    process.stdout.write(jsonOutput);
  } else {
    process.stdout.write(markdownOutput);
  }

  return 0;
}

/**
 * Checks whether this module is being executed directly as a CLI script.
 *
 * @returns {boolean}
 */
export function isDirectExecution() {
  const entryArg = process.argv[1];
  if (!entryArg) {
    return false;
  }

  /**
   * @param {string} targetPath
   * @returns {string}
   */
  const safeResolve = (targetPath) => {
    try {
      return realpathSync(targetPath);
    } catch {
      return path.resolve(targetPath);
    }
  };

  const entryPath = safeResolve(entryArg);
  const modulePath = safeResolve(fileURLToPath(import.meta.url));

  if (process.platform === 'win32') {
    return entryPath.toLowerCase() === modulePath.toLowerCase();
  }
  return entryPath === modulePath;
}

if (isDirectExecution()) {
  process.exitCode = runCli();
}
