'use strict';
const assert = require('node:assert/strict');

function requireBranch(ref) {
  assert.ok(ref === 'refs/heads/feature/galilei-final-stability-certification' ||
    ref === 'refs/heads/feature/galilei-maintenance-sprint-a', 'Unapproved TEST branch');
}

function requireRunner(actions, runner, os, repository, event) {
  assert.ok(actions === 'true' && runner === 'github-hosted' && os === 'Linux' &&
    repository === 'agustinc08/Galilei' && event === 'push', 'Hosted certification only');
}

function requireCertification() {
  const env = process.env;
  requireBranch(env.GITHUB_REF);
  requireRunner(env.GITHUB_ACTIONS, env.RUNNER_ENVIRONMENT, env.RUNNER_OS,
    env.GITHUB_REPOSITORY, env.GITHUB_EVENT_NAME);
}

if (require.main === module) requireCertification();
module.exports = { requireBranch, requireRunner, requireCertification };
