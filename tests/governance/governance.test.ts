import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import { readRepoJson, readRepoText, resolveRepoPath } from '../helpers/workflow-yaml.ts';

interface RepositoryMetadata {
  type?: string;
  url?: string;
}

interface PackageJsonMetadata {
  name?: string;
  version?: string;
  private?: boolean;
  license?: string;
  description?: string;
  homepage?: string;
  repository?: RepositoryMetadata;
}

const GOVERNANCE_FILES = [
  'LICENSE',
  'COMMERCIAL_LICENSE.md',
  'SECURITY.md',
  'CONTRIBUTING.md',
  'CODE_OF_CONDUCT.md',
] as const;

const RAW_EMAIL_PATTERN = /@[a-z0-9.-]+\.[a-z]{2,}/i;
const PLACEHOLDER_PATTERN = /\[INSERT|<year>|<name of author>/i;

describe('public repository governance and readiness', () => {
  it('root governance files exist', () => {
    for (const file of GOVERNANCE_FILES) {
      assert.strictEqual(
        existsSync(resolveRepoPath(file)),
        true,
        `Expected root governance file ${file} to exist`,
      );
    }
  });

  it('LICENSE contains verbatim GNU AGPL-3.0', () => {
    const licenseText = readRepoText('LICENSE');

    assert.ok(
      licenseText.trimStart().startsWith('GNU AFFERO GENERAL PUBLIC LICENSE'),
      'LICENSE must start with GNU AFFERO GENERAL PUBLIC LICENSE',
    );
    assert.ok(
      licenseText.includes('Version 3, 19 November 2007'),
      'LICENSE must include AGPL-3.0 version header',
    );
    assert.ok(
      licenseText.includes('END OF TERMS AND CONDITIONS'),
      'LICENSE must include END OF TERMS AND CONDITIONS marker',
    );
    assert.ok(
      licenseText.length >= 30_000,
      `LICENSE length (${licenseText.length}) must be at least 30,000 characters`,
    );

    // Custom dual-license or pricing clauses in LICENSE break GitHub Licensee SPDX detection.
    assert.strictEqual(
      licenseText.includes('COMMERCIAL_LICENSE.md'),
      false,
      'LICENSE must not reference COMMERCIAL_LICENSE.md',
    );
    assert.strictEqual(
      /dual[- ]license/i.test(licenseText),
      false,
      'LICENSE must not embed dual-license clauses',
    );
    assert.strictEqual(
      /commercial license/i.test(licenseText),
      false,
      'LICENSE must not embed commercial licensing terms',
    );
    assert.strictEqual(
      /revenue[- ]share/i.test(licenseText),
      false,
      'LICENSE must not embed revenue-share terms',
    );
    assert.strictEqual(
      /flat (annual|perpetual )?fee/i.test(licenseText),
      false,
      'LICENSE must not embed flat-fee pricing terms',
    );
  });

  it('governance files maintain privacy hygiene and required policy sections', () => {
    const markdownPolicyFiles = [
      'COMMERCIAL_LICENSE.md',
      'SECURITY.md',
      'CODE_OF_CONDUCT.md',
      'CONTRIBUTING.md',
      'README.md',
    ] as const;

    for (const file of markdownPolicyFiles) {
      const content = readRepoText(file);
      assert.strictEqual(
        RAW_EMAIL_PATTERN.test(content),
        false,
        `${file} must not expose raw private email addresses`,
      );
      assert.strictEqual(
        PLACEHOLDER_PATTERN.test(content),
        false,
        `${file} must not contain leftover template placeholders`,
      );
    }

    const commercialLicense = readRepoText('COMMERCIAL_LICENSE.md');
    assert.ok(commercialLicense.includes('Copyright (c) 2026 tommardev'));
    assert.ok(commercialLicense.includes('AGPL-3.0-only'));
    assert.ok(commercialLicense.includes('https://github.com/tommardev'));

    const securityPolicy = readRepoText('SECURITY.md');
    assert.ok(securityPolicy.includes('security/advisories/new'));
    assert.ok(securityPolicy.includes('SSRF'));
    assert.ok(securityPolicy.includes('Supported Versions'));
    assert.ok(
      securityPolicy.includes('minimal contact-request issue'),
      'SECURITY.md must document the safe contact-request issue fallback',
    );
    assert.ok(
      /never.*include exploit details/i.test(securityPolicy),
      'SECURITY.md must warn against including exploit details in a public issue',
    );

    const codeOfConduct = readRepoText('CODE_OF_CONDUCT.md');
    assert.ok(codeOfConduct.includes('Contributor Covenant'));
    assert.ok(codeOfConduct.includes('2.1'));
    assert.ok(
      codeOfConduct.includes('minimal contact-request issue'),
      'CODE_OF_CONDUCT.md must document the safe contact-request issue fallback',
    );
    assert.ok(
      codeOfConduct.includes('do not include confidential incident details'),
      'CODE_OF_CONDUCT.md must warn against posting confidential incident details in a public issue',
    );

    const contributing = readRepoText('CONTRIBUTING.md');
    const requiredContributingTokens = [
      '24.x',
      'Conventional Commits',
      'npm test',
      'npx tsc --noEmit --incremental false',
      'npm run lint',
      'npm run build',
      'AGPL-3.0-only',
      'COMMERCIAL_LICENSE.md',
      'sublicense',
    ] as const;

    for (const token of requiredContributingTokens) {
      assert.ok(
        contributing.includes(token),
        `CONTRIBUTING.md must document "${token}"`,
      );
    }

    assert.strictEqual(
      contributing.includes('22.18'),
      false,
      'CONTRIBUTING.md must not retain stale Node.js 22.18 references',
    );
  });

  it('package.json contains public-readiness metadata while staying private', () => {
    const pkg = readRepoJson<PackageJsonMetadata>('package.json');

    assert.strictEqual(pkg.private, true);
    assert.strictEqual(pkg.license, 'AGPL-3.0-only');
    assert.strictEqual(pkg.homepage, 'https://eshop-trust-checker.vercel.app');
    assert.strictEqual(pkg.repository?.type, 'git');
    assert.strictEqual(
      pkg.repository?.url,
      'git+https://github.com/tommardev/eshop-trust-checker.git',
    );
  });

  it('README.md includes governance pointers and Phase-A badges without premature workflow badges', () => {
    const readme = readRepoText('README.md');

    assert.ok(
      readme.includes('Copyright (c) 2026 tommardev'),
      'README.md must include Copyright (c) 2026 tommardev',
    );
    assert.ok(
      readme.includes('AGPL-3.0-only'),
      'README.md must explicitly mention AGPL-3.0-only',
    );

    const expectedGovernanceLinkPatterns = [
      /\[[^\]]+\]\(LICENSE\)/,
      /\[[^\]]+\]\(COMMERCIAL_LICENSE\.md\)/,
      /\[[^\]]+\]\(SECURITY\.md\)/,
      /\[[^\]]+\]\(CONTRIBUTING\.md\)/,
      /\[[^\]]+\]\(CODE_OF_CONDUCT\.md\)/,
    ] as const;

    for (const pattern of expectedGovernanceLinkPatterns) {
      assert.ok(
        pattern.test(readme),
        `README.md must contain a markdown link matching ${pattern}`,
      );
    }

    assert.ok(readme.includes('[![License:'), 'README.md must include License badge');
    assert.ok(
      readme.includes('[![GitHub Issues](https://img.shields.io/github/issues/tommardev/eshop-trust-checker)]'),
      'README.md must include GitHub Issues badge',
    );
    assert.ok(
      readme.includes('[![Last Commit](https://img.shields.io/github/last-commit/tommardev/eshop-trust-checker)]'),
      'README.md must include Last Commit badge',
    );
    assert.ok(
      readme.includes('<!-- x-release-please-version -->'),
      'README.md must preserve x-release-please-version marker',
    );

    assert.ok(
      readme.includes('actions/workflows/ci.yml/badge.svg'),
      'README.md must include CI workflow status badge',
    );
    assert.ok(
      readme.includes('actions/workflows/codeql.yml/badge.svg'),
      'README.md must include CodeQL workflow status badge',
    );

    assert.ok(readme.includes('24.x'), 'README.md must document Node.js 24.x requirement');
    assert.ok(readme.includes('24 LTS'), 'README.md must document Node 24 LTS runtime');
    assert.strictEqual(
      readme.includes('22.18'),
      false,
      'README.md must not retain stale Node.js 22.18 references',
    );

    const prematureWorkflowBadges = ['workflows/security.yml'] as const;

    for (const workflowPath of prematureWorkflowBadges) {
      assert.strictEqual(
        readme.includes(workflowPath),
        false,
        `README.md must not include premature workflow badge for ${workflowPath}`,
      );
    }
  });
});
