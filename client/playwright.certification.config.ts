import { defineConfig } from '@playwright/test';
import { getE2eArtifactPath } from './tests/qa-credentials';

const origin = 'http://127.0.0.1:4619';

export default defineConfig({
  testDir: './tests',
  testMatch: ['final-stability.real.e2e.spec.ts', 'jurisprudencia-j901.e2e.spec.ts'],
  forbidOnly: true,
  workers: 1,
  timeout: 45_000,
  outputDir: getE2eArtifactPath('certification'),
  reporter: [['list'], ['json', { outputFile: getE2eArtifactPath('report.json') }]],
  use: {
    baseURL: origin,
    browserName: 'chromium',
    timezoneId: 'America/Argentina/Buenos_Aires',
    locale: 'es-AR',
    trace: 'off',
  },
  webServer: {
    command: 'pnpm exec vite preview --host 127.0.0.1 --strictPort --port 4619',
    url: `${origin}/api/health/ready`,
    reuseExistingServer: false,
    env: { BJC_DEV_API_PROXY: 'http://127.0.0.1:4618' },
  },
});
