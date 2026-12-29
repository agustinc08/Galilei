import { defineConfig } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const here = path.dirname(fileURLToPath(import.meta.url));
const baseURL = process.env.UX_QA_BASE_URL;
if (!baseURL || !/^http:\/\/127\.0\.0\.1:\d+$/u.test(baseURL)) {
  throw new Error('El ejecutor visual necesita su propio servidor sintético en loopback.');
}

export default defineConfig({
  testDir: path.join(here, 'visual'),
  testMatch: 'pixel.spec.cjs',
  outputDir: path.resolve(process.env.GALILEI_VISUAL_OUTPUT || path.join(os.tmpdir(), 'galilei-visual-test'), 'results'),
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  updateSnapshots: 'none',
  workers: 1,
  retries: 0,
  forbidOnly: true,
  timeout: 45_000,
  reporter: 'list',
  expect: {
    timeout: 10_000,
    toHaveScreenshot: {
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      threshold: 0.04,
      maxDiffPixels: 12,
    },
  },
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
    colorScheme: 'light',
    serviceWorkers: 'block',
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
  },
});
