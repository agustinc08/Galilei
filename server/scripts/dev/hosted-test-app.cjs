'use strict';
const assert = require('node:assert/strict');
const { NestFactory } = require('@nestjs/core');
const { ValidationPipe } = require('@nestjs/common');


module.exports = async function startTestApp() {
  const env = process.env;
  assert.equal(env.RUNNER_ENVIRONMENT,'github-hosted');
  assert.equal(env.GITHUB_ACTIONS,'true');
  assert.equal(env.BJC_DEPLOYMENT_ENV,'development');
  assert.match(env.DATABASE_URL, /^postgresql:\/\/bjc_dev:[a-f0-9]+@127\.0\.0\.1:55435\/galilei_page_aware_suite9_(fresh|from38)$/u);
  assert.equal(env.OPENSEARCH_NODE,'http://127.0.0.1:19239');
  const { createApplicationAfterPreflight } = require('../../dist/src/config/runtime-bootstrap');
  const { AppModule } = require('../../dist/src/app.module');
  const { SafeExceptionFilter } = require('../../dist/src/safe-exception.filter');
  const { LocalApiRateLimiter } = require('../../dist/src/rate-limit.middleware');
  const { application: app } = await createApplicationAfterPreflight(env,
    () => NestFactory.create(AppModule, { logger: ['error'] }));
  try {
    const limiter = new LocalApiRateLimiter();
    app.set('json replacer',require('../../dist/src/http-json-value').httpJsonValue);
    app.use(limiter.middleware());
    app.useGlobalInterceptors(limiter.authenticated());
    app.useGlobalFilters(new SafeExceptionFilter());
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    app.setGlobalPrefix('api');
    await app.listen(0, '127.0.0.1');
    return app;
  } catch (error) {
    await app.close();
    throw error;
  }
};
