import { expect, test as base, type TestInfo, type WorkerInfo } from '@playwright/test';
import path from 'path';
import { writeFileSync } from 'fs';

import { AccessibilityAuditor } from '../audits/accessibility-auditor';
import { SecurityAuditor } from '../audits/security-auditor';
import { resolveRuntimeConfig, type RuntimeConfig } from '../config/runtime-config';
import { logger } from '../core/logger';
import type { AppContext, RunContext, TestContext } from '../types';
import { buildTestContext, createRunId, toIsoTimestamp } from '../utils';
import { DatabaseFixture } from './database.fixture';

export type OneQAStep = <T>(title: string, body: () => Promise<T>) => Promise<T>;
const executionRunId = createRunId('oneqa');

export interface OneQABaseFixtures {
  testContext: TestContext;
  step: OneQAStep;
  accessibilityAuditor: AccessibilityAuditor;
  securityAuditor: SecurityAuditor;
  database: DatabaseFixture;
}

export interface OneQAWorkerFixtures {
  runtimeConfig: RuntimeConfig;
  appContext: AppContext;
  runContext: RunContext;
}

export const oneQATest = base.extend<OneQABaseFixtures, OneQAWorkerFixtures>({
  runContext: [
    async ({ browserName: _browserName }, use, workerInfo: WorkerInfo) => {
      await use({
        runId: executionRunId,
        workerIndex: workerInfo.workerIndex,
        startedAt: toIsoTimestamp(),
      });
    },
    { scope: 'worker' },
  ],
  runtimeConfig: [
    async ({ browserName: _browserName }, use) => {
      await use(resolveRuntimeConfig());
    },
    { scope: 'worker' },
  ],
  appContext: [
    async ({ runtimeConfig, runContext }, use) => {
      await use({
        projectName: runtimeConfig.projectName,
        environmentName: runtimeConfig.environmentName,
        baseUrl: runtimeConfig.baseUrl,
        apiUrl: runtimeConfig.apiUrl,
        dashboardUrl: runtimeConfig.dashboardUrl,
        runId: runContext.runId,
      });
    },
    { scope: 'worker' },
  ],
  testContext: async ({ runContext }, use, testInfo: TestInfo) => {
    await use(buildTestContext(runContext, testInfo));
  },
  accessibilityAuditor: async ({ page, testContext }, use) => {
    await use(
      new AccessibilityAuditor(
        page,
        logger.child({
          component: 'AccessibilityAuditor',
          runId: testContext.runId,
          testId: testContext.testId,
        }),
      ),
    );
  },
  securityAuditor: async ({ page, request, testContext }, use) => {
    await use(
      new SecurityAuditor(
        page,
        request,
        logger.child({
          component: 'SecurityAuditor',
          runId: testContext.runId,
          testId: testContext.testId,
        }),
      ),
    );
  },
  database: async ({ testContext }, use) => {
    const dbFixture = new DatabaseFixture(
      {
        host: process.env.DB_HOST ?? 'localhost',
        port: parseInt(process.env.DB_PORT ?? '5432'),
        username: process.env.DB_USER ?? 'test',
        password: process.env.DB_PASSWORD ?? 'test',
        database: process.env.DB_NAME ?? 'testdb',
        dialect: (process.env.DB_DIALECT ?? 'postgres') as 'postgres' | 'mysql' | 'sqlite',
      },
      logger.child({
        component: 'DatabaseFixture',
        runId: testContext.runId,
        testId: testContext.testId,
      }),
    );

    await use(dbFixture);

    // Cleanup after test
    await dbFixture.cleanup();
  },
  step: async ({ testContext }, use) => {
    await use(async <T>(title: string, body: () => Promise<T>) => {
      logger.info(`Starting step: ${title}`, {
        runId: testContext.runId,
        testId: testContext.testId,
      });

      try {
        return await base.step(title, body);
      } catch (error) {
        logger.error(`Failed step: ${title}`, {
          runId: testContext.runId,
          testId: testContext.testId,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
        throw error;
      }
    });
  },
});

/**
 * Automatic screenshot and trace capture on test failure
 * Provides better debugging information for failed tests
 */
oneQATest.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status !== 'passed') {
    const outputDir = testInfo.outputDir;

    // Capture full-page screenshot
    try {
      const screenshotPath = path.join(outputDir, 'failure-screenshot.png');
      await page.screenshot({ path: screenshotPath, fullPage: true });
      testInfo.attachments.push({
        name: 'failure-screenshot',
        path: screenshotPath,
        mimeType: 'image/png',
      });
      logger.error('Test failed - screenshot captured', {
        testTitle: testInfo.title,
        screenshotPath,
      });
    } catch (error) {
      logger.error('Failed to capture screenshot', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    // Capture trace if available
    try {
      const tracePath = path.join(outputDir, 'failure-trace.zip');
      await page.context().tracing.stop({ path: tracePath });
      testInfo.attachments.push({
        name: 'failure-trace',
        path: tracePath,
        mimeType: 'application/zip',
      });
      logger.error('Test failed - trace captured', {
        testTitle: testInfo.title,
        tracePath,
      });
    } catch (error) {
      logger.error('Failed to capture trace', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }

    // Capture browser console logs
    try {
      const consoleLogs = await page.evaluate(() => {
        return (window as any).__consoleLogs ?? [];
      });

      if (consoleLogs.length > 0) {
        const logsPath = path.join(outputDir, 'console-logs.json');
        writeFileSync(logsPath, JSON.stringify(consoleLogs, null, 2));
        testInfo.attachments.push({
          name: 'console-logs',
          path: logsPath,
          mimeType: 'application/json',
        });
      }
    } catch {
      // Console logs might not be available
    }
  }
});

export { expect };

