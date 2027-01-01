import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  TRIAGE_MARKER,
  computeAlertFingerprint,
  computeDesiredLabels,
  extractFingerprint,
  fetchAllPages,
  getPriorityLabelForAlerts,
  normalizeAlert,
  parseNextLink,
  redactSecret,
  renderRunSummary,
  renderTriageIssueBody,
  runCli,
  sanitizeGitHubHtmlUrl,
  sortAlerts,
  triageCodeqlAlerts,
} from '../../scripts/triage-codeql-alerts.mjs';
import { resolveRepoPath } from '../helpers/workflow-yaml.ts';

const SCRIPT_PATH = resolveRepoPath('scripts/triage-codeql-alerts.mjs');
const TEST_REPO = 'tommardev/eshop-trust-checker';
const TEST_TOKEN = 'ghs_super_secret_test_token_12345';

interface RecordedRequest {
  method: string;
  url: string;
  body: unknown;
}

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json',
      ...headers,
    },
  });
}

function makeRawAlert(
  number: number,
  severity: string,
  ruleId: string,
  filePath: string,
  startLine: number,
) {
  return {
    number,
    html_url: `https://github.com/${TEST_REPO}/security/code-scanning/${number}`,
    rule: {
      id: ruleId,
      security_severity_level: severity,
      severity: 'error',
      description: `Rule ${ruleId}`,
    },
    most_recent_instance: {
      location: {
        path: filePath,
        start_line: startLine,
      },
    },
  };
}

describe('scripts/triage-codeql-alerts.mjs (offline unit & CLI tests)', () => {
  it('produces deterministic sorting and SHA-256 fingerprints regardless of input order', () => {
    const alertA = normalizeAlert(makeRawAlert(3, 'high', 'js/request-forgery', 'src/lib/security.ts', 198));
    const alertB = normalizeAlert(makeRawAlert(1, 'medium', 'js/polynomial-redos', 'src/lib/vvtat-checker.ts', 49));
    const alertC = normalizeAlert(makeRawAlert(2, 'critical', 'js/sql-injection', 'src/lib/db.ts', 12));

    const sorted1 = sortAlerts([alertB, alertA, alertC]);
    const sorted2 = sortAlerts([alertC, alertB, alertA]);

    assert.deepStrictEqual(
      sorted1.map((a) => a.number),
      [2, 3, 1],
    );
    assert.deepStrictEqual(sorted1, sorted2);

    const fp1 = computeAlertFingerprint([alertB, alertA, alertC]);
    const fp2 = computeAlertFingerprint([alertC, alertA, alertB]);
    assert.strictEqual(fp1, fp2);
    assert.match(fp1, /^[0-9a-f]{64}$/);

    const changedLine = normalizeAlert(makeRawAlert(3, 'high', 'js/request-forgery', 'src/lib/security.ts', 205));
    const fpChanged = computeAlertFingerprint([alertB, changedLine, alertC]);
    assert.notStrictEqual(fp1, fpChanged);
  });

  it('maps critical/high/medium/low/unknown alert severities to priority/P0-P2 and creates tracking issue without POST /labels', async () => {
    const criticalAlert = normalizeAlert(makeRawAlert(9, 'critical', 'js/rce', 'src/lib/security.ts', 12));
    const highAlert = normalizeAlert(makeRawAlert(3, 'high', 'js/request-forgery', 'src/lib/security.ts', 198));
    const mediumAlert = normalizeAlert(makeRawAlert(1, 'medium', 'js/polynomial-redos', 'src/lib/vvtat-checker.ts', 49));
    const lowAlert = normalizeAlert(makeRawAlert(2, 'low', 'js/unused-var', 'src/lib/vvtat-checker.ts', 51));
    const unknownAlert = normalizeAlert(makeRawAlert(4, 'unknown', 'js/custom-rule', 'src/lib/vvtat-checker.ts', 55));
    assert.strictEqual(getPriorityLabelForAlerts([mediumAlert, criticalAlert]), 'priority/P0');
    assert.strictEqual(getPriorityLabelForAlerts([mediumAlert, highAlert]), 'priority/P1');
    assert.strictEqual(getPriorityLabelForAlerts([mediumAlert]), 'priority/P2');
    assert.strictEqual(getPriorityLabelForAlerts([lowAlert]), 'priority/P2');
    assert.strictEqual(getPriorityLabelForAlerts([unknownAlert]), 'priority/P2');

    const criticalLabels = computeDesiredLabels([mediumAlert, criticalAlert], [
      'bug',
      'security',
      'ready-for-plan',
      'priority/P0',
    ]);
    assert.deepStrictEqual(criticalLabels.desiredLabels, ['bug', 'security', 'ready-for-plan', 'priority/P0']);
    assert.deepStrictEqual(criticalLabels.appliedLabels, ['bug', 'security', 'ready-for-plan', 'priority/P0']);
    assert.deepStrictEqual(criticalLabels.missingLabels, []);

    const highLabels = computeDesiredLabels([mediumAlert, highAlert], [
      'bug',
      'security',
      'ready-for-plan',
      'priority/P1',
    ]);
    assert.deepStrictEqual(highLabels.desiredLabels, ['bug', 'security', 'ready-for-plan', 'priority/P1']);
    assert.deepStrictEqual(highLabels.appliedLabels, ['bug', 'security', 'ready-for-plan', 'priority/P1']);
    assert.deepStrictEqual(highLabels.missingLabels, []);

    const requests: RecordedRequest[] = [];
    const rawAlerts = [
      makeRawAlert(3, 'high', 'js/request-forgery', 'src/lib/security.ts', 198),
      makeRawAlert(1, 'medium', 'js/polynomial-redos', 'src/lib/vvtat-checker.ts', 49),
    ];

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ method, url, body: parsedBody });

      assert.strictEqual(init?.redirect, 'manual');

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse(rawAlerts);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([]);
      }
      if (method === 'GET' && url.includes('/labels?per_page=100')) {
        return jsonResponse([
          { name: 'bug' },
          { name: 'security' },
          { name: 'ready-for-plan' },
          { name: 'priority/P1' },
        ]);
      }
      if (method === 'POST' && url.endsWith('/issues')) {
        return jsonResponse({ number: 101, html_url: `https://github.com/${TEST_REPO}/issues/101` }, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'created');
    assert.strictEqual(result.openAlertsCount, 2);
    assert.strictEqual(result.highOrCriticalCount, 1);
    assert.strictEqual(result.issueNumber, 101);
    assert.deepStrictEqual(result.appliedLabels, ['bug', 'security', 'ready-for-plan', 'priority/P1']);
    assert.deepStrictEqual(result.missingLabels, []);

    const postIssueCalls = requests.filter((req) => req.method === 'POST' && req.url.endsWith('/issues'));
    assert.strictEqual(postIssueCalls.length, 1);
    const payload = postIssueCalls[0].body as { title: string; body: string; labels: string[] };
    assert.deepStrictEqual(payload.labels, ['bug', 'security', 'ready-for-plan', 'priority/P1']);
    assert.ok(payload.body.includes(TRIAGE_MARKER));
    assert.strictEqual(extractFingerprint(payload.body), result.fingerprint);

    const postLabelCalls = requests.filter((req) => req.method === 'POST' && req.url.includes('/labels'));
    assert.strictEqual(postLabelCalls.length, 0);
  });

  it('assigns priority/P2 for medium/low-only alerts and fails closed when repo labels are missing', async () => {
    const requests: RecordedRequest[] = [];
    const rawAlerts = [
      makeRawAlert(1, 'medium', 'js/polynomial-redos', 'src/lib/vvtat-checker.ts', 49),
    ];

    const labelPreview = computeDesiredLabels(rawAlerts.map(normalizeAlert), ['Bug']);
    assert.deepStrictEqual(labelPreview.desiredLabels, ['bug', 'security', 'ready-for-plan', 'priority/P2']);
    assert.deepStrictEqual(labelPreview.appliedLabels, ['Bug']);
    assert.deepStrictEqual(labelPreview.missingLabels, ['security', 'ready-for-plan', 'priority/P2']);

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ method, url, body: parsedBody });

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse(rawAlerts);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([]);
      }
      if (method === 'GET' && url.includes('/labels?per_page=100')) {
        return jsonResponse([{ name: 'bug' }]);
      }
      if (method === 'POST' && url.endsWith('/issues')) {
        return jsonResponse({ number: 102, html_url: `https://github.com/${TEST_REPO}/issues/102` }, 201);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'created');
    assert.deepStrictEqual(result.appliedLabels, ['bug']);
    assert.deepStrictEqual(result.missingLabels, ['security', 'ready-for-plan', 'priority/P2']);

    const postIssue = requests.find((req) => req.method === 'POST' && req.url.endsWith('/issues'));
    assert.ok(postIssue);
    assert.deepStrictEqual((postIssue.body as { labels: string[] }).labels, ['bug']);
    assert.strictEqual(
      requests.filter((req) => req.method === 'POST' && req.url.includes('/labels')).length,
      0,
    );
  });

  it('updates an existing tracking issue body in-place on fingerprint change without sending labels', async () => {
    const requests: RecordedRequest[] = [];
    const rawAlerts = [
      makeRawAlert(4, 'high', 'js/xss', 'src/components/view.tsx', 44),
    ];
    const oldBody = `${TRIAGE_MARKER}\n<!-- codeql-triage-fingerprint:${'0'.repeat(64)} -->\nOld content`;

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ method, url, body: parsedBody });

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse(rawAlerts);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([
          {
            number: 99,
            html_url: `https://github.com/${TEST_REPO}/issues/99`,
            body: oldBody,
            labels: [{ name: 'bug' }, { name: 'planning-in-progress' }],
          },
        ]);
      }
      if (method === 'PATCH' && url.endsWith('/issues/99')) {
        return jsonResponse({ number: 99, html_url: `https://github.com/${TEST_REPO}/issues/99` });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'updated');
    assert.strictEqual(result.issueNumber, 99);

    const patchCalls = requests.filter((req) => req.method === 'PATCH' && req.url.endsWith('/issues/99'));
    assert.strictEqual(patchCalls.length, 1);
    const patchPayload = patchCalls[0].body as Record<string, unknown>;
    assert.strictEqual('labels' in patchPayload, false, 'PATCH payload must never include labels');
    assert.strictEqual(typeof patchPayload.body, 'string');
    assert.strictEqual(extractFingerprint(String(patchPayload.body)), result.fingerprint);
  });

  it('returns unchanged with zero mutating calls when the existing issue fingerprint matches', async () => {
    const requests: RecordedRequest[] = [];
    const rawAlerts = [
      makeRawAlert(1, 'medium', 'js/polynomial-redos', 'src/lib/vvtat-checker.ts', 49),
    ];
    const normalized = rawAlerts.map(normalizeAlert);
    const currentFp = computeAlertFingerprint(normalized);
    const currentBody = renderTriageIssueBody({
      alerts: normalized,
      fingerprint: currentFp,
      branch: 'main',
      repository: TEST_REPO,
    });

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      requests.push({ method, url, body: init?.body });

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse(rawAlerts);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([
          {
            number: 99,
            html_url: `https://github.com/${TEST_REPO}/issues/99`,
            body: currentBody,
          },
        ]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'unchanged');
    assert.strictEqual(result.issueNumber, 99);
    assert.strictEqual(
      requests.filter((req) => req.method !== 'GET').length,
      0,
      'Unchanged triage run must perform zero mutating requests',
    );
  });

  it('auto-closes an existing tracking issue with a comment and without sending labels when open alerts drop to 0', async () => {
    const requests: RecordedRequest[] = [];

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      const parsedBody = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({ method, url, body: parsedBody });

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse([]);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([
          {
            number: 99,
            html_url: `https://github.com/${TEST_REPO}/issues/99`,
            body: `${TRIAGE_MARKER}\nold alerts`,
          },
        ]);
      }
      if (method === 'POST' && url.endsWith('/issues/99/comments')) {
        return jsonResponse({ id: 500 }, 201);
      }
      if (method === 'PATCH' && url.endsWith('/issues/99')) {
        return jsonResponse({ number: 99, state: 'closed' });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'closed');
    assert.strictEqual(result.openAlertsCount, 0);
    assert.strictEqual(result.issueNumber, 99);

    const commentCall = requests.find((req) => req.method === 'POST' && req.url.endsWith('/issues/99/comments'));
    assert.ok(commentCall);
    const closeCall = requests.find((req) => req.method === 'PATCH' && req.url.endsWith('/issues/99'));
    assert.ok(closeCall);
    assert.deepStrictEqual(closeCall.body, { state: 'closed', state_reason: 'completed' });
    assert.strictEqual('labels' in (closeCall.body as Record<string, unknown>), false);
  });

  it('returns noop with zero mutating calls when there are 0 alerts and no existing tracking issue', async () => {
    const requests: RecordedRequest[] = [];

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      requests.push({ method, url, body: init?.body });

      if (method === 'GET' && url.includes('/code-scanning/alerts')) {
        return jsonResponse([]);
      }
      if (method === 'GET' && url.includes('/issues?state=open')) {
        return jsonResponse([]);
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'noop');
    assert.strictEqual(result.openAlertsCount, 0);
    assert.strictEqual(result.issueNumber, null);
    assert.strictEqual(requests.filter((req) => req.method !== 'GET').length, 0);
  });

  it('merges paginated alerts and issues, ignores pull requests containing the marker, and rejects cross-origin Link headers', async () => {
    const alertPage1 = [makeRawAlert(1, 'medium', 'js/rule-a', 'src/a.ts', 10)];
    const alertPage2 = [makeRawAlert(2, 'high', 'js/rule-b', 'src/b.ts', 20)];
    const nextAlertsUrl = `https://api.github.com/repos/${TEST_REPO}/code-scanning/alerts?state=open&tool_name=CodeQL&ref=refs%2Fheads%2Fmain&per_page=100&page=2`;
    const nextIssuesUrl = `https://api.github.com/repos/${TEST_REPO}/issues?state=open&per_page=100&page=2`;

    const patchTargets: string[] = [];

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (method === 'GET' && url.includes('/code-scanning/alerts') && !url.includes('page=2')) {
        return jsonResponse(alertPage1, 200, { link: `<${nextAlertsUrl}>; rel="next"` });
      }
      if (method === 'GET' && url === nextAlertsUrl) {
        return jsonResponse(alertPage2);
      }
      if (method === 'GET' && url.includes('/issues?state=open') && !url.includes('page=2')) {
        return jsonResponse(
          [
            {
              number: 50,
              pull_request: { url: 'https://api.github.com/repos/x/y/pulls/50' },
              body: `${TRIAGE_MARKER}\nPR mentioning the marker must be ignored`,
            },
          ],
          200,
          { link: `<${nextIssuesUrl}>; rel="next"` },
        );
      }
      if (method === 'GET' && url === nextIssuesUrl) {
        return jsonResponse([
          {
            number: 120,
            html_url: `https://github.com/${TEST_REPO}/issues/120`,
            body: `${TRIAGE_MARKER}\n<!-- codeql-triage-fingerprint:${'a'.repeat(64)} -->`,
          },
        ]);
      }
      if (method === 'PATCH' && url.endsWith('/issues/120')) {
        patchTargets.push(url);
        return jsonResponse({ number: 120 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const result = await triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      fetchImpl,
    });

    assert.strictEqual(result.action, 'updated');
    assert.strictEqual(result.openAlertsCount, 2);
    assert.strictEqual(result.highOrCriticalCount, 1);
    assert.strictEqual(result.issueNumber, 120);
    assert.strictEqual(patchTargets.length, 1);

    assert.throws(
      () => parseNextLink('<https://evil.example/repos/x/y/issues?page=2>; rel="next"'),
      /cross-origin/i,
    );
    assert.strictEqual(
      parseNextLink('<https://api.github.com/repos/x/y/issues?note=rel%3D%22next%22&rel="next">; rel="prev"'),
      null,
      'parseNextLink must inspect Link parameters only, not query text inside <url>',
    );
    assert.strictEqual(
      parseNextLink('<https://api.github.com/repos/x/y/issues?page=2>; rel=next', 'https://API.GITHUB.COM:443/'),
      'https://api.github.com/repos/x/y/issues?page=2',
      'parseNextLink must support RFC 8288 unquoted rel=next and normalized apiBase casing/default port',
    );

    await assert.rejects(
      fetchAllPages('https://api.github.com/repos/x/y/issues?per_page=100', {
        token: TEST_TOKEN,
        maxPages: 2,
        fetchImpl: async () =>
          jsonResponse([{ number: 1 }], 200, {
            link: '<https://api.github.com/repos/x/y/issues?per_page=100&page=2>; rel="next"',
          }),
      }),
      /exceeded maxPages/i,
    );
  });

  it('rejects Markdown link-injection URLs and produces untainted summary output', async () => {
    assert.strictEqual(
      sanitizeGitHubHtmlUrl('https://github.com/org/repo/issues/1)[fake](https://evil.example'),
      null,
    );
    assert.strictEqual(
      sanitizeGitHubHtmlUrl('https://evil.example/org/repo/issues/1'),
      null,
    );
    assert.strictEqual(
      sanitizeGitHubHtmlUrl('https://github.com/tommardev/eshop-trust-checker/issues/101'),
      'https://github.com/tommardev/eshop-trust-checker/issues/101',
    );

    const maliciousAlert = normalizeAlert({
      ...makeRawAlert(9, 'high', 'js/test', 'src/a.ts', 12),
      html_url: 'https://github.com/tommardev/eshop-trust-checker/security/code-scanning/9)[click](https://evil.example',
    });
    const body = renderTriageIssueBody({
      alerts: [maliciousAlert],
      fingerprint: 'a'.repeat(64),
      branch: 'main',
      repository: TEST_REPO,
    });
    assert.strictEqual(body.includes('evil.example'), false);
    assert.ok(body.includes('| #9 |'));

    const summary = renderRunSummary({
      repository: TEST_REPO,
      branch: 'main',
      action: 'created',
      openAlertsCount: 1,
      highOrCriticalCount: 1,
      issueNumber: 101,
      issueUrl: 'https://github.com/tommardev/eshop-trust-checker/issues/101)[evil](https://evil.example',
      appliedLabels: ['Bug', 'Security', 'ready-for-plan', 'priority/P0', 'priority/P1', 'priority/P2', 'injected-untrusted-label'],
      missingLabels: [],
      dryRun: false,
      fingerprint: 'abcdef0123456789'.repeat(4),
    });
    assert.strictEqual(summary.includes('evil.example'), false);
    assert.strictEqual(summary.includes('injected-untrusted-label'), false);
    assert.ok(summary.includes('| Tracking issue | #101 |'));
    assert.ok(
      summary.includes(
        '| Applied labels | `bug`, `security`, `ready-for-plan`, `priority/P0`, `priority/P1`, `priority/P2` |',
      ),
    );

    let errOut = '';
    const badTimeoutCode = await runCli(
      ['--repo', TEST_REPO, '--timeout-ms', '500abc'],
      { GITHUB_TOKEN: TEST_TOKEN },
      {
        stdout: { write: () => {} },
        stderr: { write: (chunk: string) => { errOut += chunk; } },
      },
    );
    assert.strictEqual(badTimeoutCode, 1);
    assert.match(errOut, /Invalid --timeout-ms value/);
  });

  it('aborts slow requests via AbortController timeout, redacts GITHUB_TOKEN in errors, and supports dryRun + summary file output', async (t) => {
    // 1. Timeout + secret redaction
    t.mock.timers.enable({ apis: ['setTimeout'] });
    t.after(() => {
      t.mock.timers.reset();
    });

    const slowFetch: typeof fetch = (_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener(
          'abort',
          () => reject(new DOMException(`Aborted with ${TEST_TOKEN}`, 'AbortError')),
          { once: true },
        );
      });
    };

    const timeoutPromise = triageCodeqlAlerts({
      repository: TEST_REPO,
      token: TEST_TOKEN,
      timeoutMs: 500,
      fetchImpl: slowFetch,
    });
    await Promise.resolve();
    t.mock.timers.tick(500);

    await assert.rejects(timeoutPromise, (err: Error) => {
      assert.match(err.message, /timed out after 500ms/i);
      assert.strictEqual(err.message.includes(TEST_TOKEN), false, 'Error must never leak token');
      return true;
    });
    t.mock.timers.reset();

    assert.strictEqual(
      redactSecret(`Failed with bearer ${TEST_TOKEN} in header`, TEST_TOKEN),
      'Failed with bearer [REDACTED] in header',
    );

    // 2. dryRun via runCli with summary file output (zero POST/PATCH)
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), 'codeql-triage-test-'));
    const summaryPath = path.join(tmpDir, 'summary.md');
    const methods: string[] = [];
    let stdoutText = '';
    let stderrText = '';

    try {
      const code = await runCli(
        ['--repo', TEST_REPO, '--dry-run', '--summary-file', summaryPath],
        { GITHUB_TOKEN: TEST_TOKEN },
        {
          stdout: { write: (chunk: string) => { stdoutText += chunk; } },
          stderr: { write: (chunk: string) => { stderrText += chunk; } },
          fetchImpl: async (input, init) => {
            const url = String(input);
            const method = init?.method ?? 'GET';
            methods.push(method);
            if (url.includes('/code-scanning/alerts')) {
              return jsonResponse([makeRawAlert(1, 'high', 'js/test', 'src/a.ts', 5)]);
            }
            if (url.includes('/issues?state=open')) {
              return jsonResponse([]);
            }
            if (url.includes('/labels?per_page=100')) {
              return jsonResponse([
                { name: 'bug' },
                { name: 'security' },
                { name: 'ready-for-plan' },
                { name: 'priority/P1' },
              ]);
            }
            throw new Error(`Unexpected request: ${method} ${url}`);
          },
        },
      );

      assert.strictEqual(code, 0);
      assert.strictEqual(stderrText, '');
      assert.ok(stdoutText.includes('| Mode | `dry-run` |'));
      assert.ok(methods.every((m) => m === 'GET'), 'dryRun must perform zero POST/PATCH requests');

      const writtenSummary = readFileSync(summaryPath, 'utf8');
      assert.ok(writtenSummary.includes('| Action | `created` |'));
      assert.ok(writtenSummary.includes('| Open CodeQL alerts | `1` (high/critical: `1`) |'));
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('supports offline CLI --help (exit 0) and rejects missing GITHUB_TOKEN (exit 1) without leaking secrets', () => {
    const helpRun = spawnSync(process.execPath, [SCRIPT_PATH, '--help'], {
      encoding: 'utf8',
      env: { ...process.env, GITHUB_TOKEN: '' },
    });
    assert.strictEqual(helpRun.status, 0);
    assert.match(helpRun.stdout, /Usage: node scripts\/triage-codeql-alerts\.mjs/);

    const missingTokenRun = spawnSync(
      process.execPath,
      [SCRIPT_PATH, '--repo', TEST_REPO],
      {
        encoding: 'utf8',
        env: { ...process.env, GITHUB_TOKEN: '' },
      },
    );
    assert.strictEqual(missingTokenRun.status, 1);
    assert.match(missingTokenRun.stderr, /Missing required GITHUB_TOKEN/);
  });
});
