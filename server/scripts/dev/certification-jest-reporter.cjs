'use strict';
const path = require('node:path');

const postgres = 'postgres-jurisprudencia-search.adapter.spec.ts';
const sqlite = 'legacy-sqlite-search.adapter.spec.ts';
const legacySqliteTests = [
  'reproduces all legacy SQLite counts recorded as measured in the benchmark',
  'separates total matches from the paged result window',
  'binds literal input instead of treating it as SQL or a LIKE pattern',
];
const historicalParity =
  'reproduces the legacy SQLite BJC-001 count on the same complete table universe when the historical reference DB is configured';
const postgresTests = [
  'keeps case-insensitive accent handling for modern Spanish text',
  'keeps ñ distinct from n in a whitelisted party field',
  'executes phrase, boolean, prefix, suffix and NOT nodes through the shared AST',
  'keeps full-text score constant only when every matching branch guarantees a positive literal',
  'binds hostile text as a parameter and returns score explanations',
  'does not surface unpublished fixture records under the public publication policy',
];

module.exports = class CertificationJestReporter {
  onRunComplete(_contexts, results) {
    const optInNames = process.env.SEARCH_POSTGRES_TEST === '1'
      ? [historicalParity]
      : [historicalParity, ...postgresTests];
    const permitted = new Map([[postgres, optInNames], [sqlite, legacySqliteTests]]);
    const unexpected = [];
    for (const suite of results.testResults) {
      const allowed = new Set(permitted.get(path.basename(suite.testFilePath)));
      for (const test of suite.testResults) {
        if (test.status === 'pending' || test.status === 'skipped' || test.status === 'todo') {
          if (!allowed.delete(test.title)) unexpected.push(test.fullName);
        }
      }
    }
    if (!results.numPassedTests || unexpected.length) {
      this.error = new Error(
        'Certification requires executed tests and no unexpected omissions. ' + unexpected.join(' | '),
      );
      console.error(this.error.message);
    }
  }

  getLastError() {
    return this.error;
  }
};
