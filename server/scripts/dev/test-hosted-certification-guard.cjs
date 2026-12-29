'use strict';
const assert = require('node:assert/strict');
const { requireBranch, requireRunner } = require('./hosted-certification-guard.cjs');

// Pure input checks only. Never set or override the runner environment.
requireBranch('refs/heads/test');
const rejected = [undefined, '', 'refs/heads/main', 'refs/heads/dev', 'refs/pull/123/merge',
  'refs/heads/feature/galilei-final-stability-certification',
  'refs/heads/feature/galilei-maintenance-sprint-a',
  'refs/heads/test\n',
  'refs/tags/test',
  'refs/heads/test/fork',
  'refs/heads/feature/galilei-maintenance-sprint-a-test',
  'refs/heads/feature/galilei-maintenance-sprint-a\n',
  'refs/tags/feature/galilei-maintenance-sprint-a',
  'refs/heads/feature/galilei-final-stability-certification/fork'];
for (const ref of rejected) assert.throws(() => requireBranch(ref), /Unapproved TEST branch/);
const { GITHUB_ACTIONS, RUNNER_ENVIRONMENT, RUNNER_OS, GITHUB_REPOSITORY, GITHUB_EVENT_NAME } = process.env;
const actual = [GITHUB_ACTIONS, RUNNER_ENVIRONMENT, RUNNER_OS, GITHUB_REPOSITORY, GITHUB_EVENT_NAME];
const invalid = ['false', 'self-hosted', 'Windows', 'other/Galilei', 'pull_request'];
for (const [index, value] of invalid.entries()) {
  assert.throws(() => requireRunner(...actual.with(index, value)), /Hosted certification only/);
  assert.throws(() => requireRunner(...actual.with(index, undefined)), /Hosted certification only/);
}
console.log('HOSTED_GUARD_NEGATIVES=' + (rejected.length + 2 * invalid.length));
