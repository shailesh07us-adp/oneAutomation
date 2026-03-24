import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from '@playwright/test/reporter';
import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';

import { resolveRuntimeConfig, type RuntimeConfig, type RuntimeConfigOverrides } from '../config/runtime-config';
import type { DashboardPayload, DashboardSuiteResult, DashboardTestResult } from '../types';
import { logger } from '../core/logger';
import { toProjectRelativePath } from '../core/path.util';

export class OneQADashboardReporter implements Reporter {
  private readonly runtimeConfig: RuntimeConfig;
  private readonly suiteResults = new Map<string, DashboardSuiteResult>();
  private startTime!: Date;

  public constructor(options: RuntimeConfigOverrides = {}) {
    this.runtimeConfig = resolveRuntimeConfig(options);
  }

  public onBegin(config: FullConfig, suite: Suite): void {
    this.startTime = new Date();
    logger.info('Starting Playwright execution', {
      project: this.runtimeConfig.projectName,
      environment: this.runtimeConfig.environmentName,
      workers: config.workers,
      tests: suite.allTests().length,
    });
  }

  public onTestEnd(test: TestCase, result: TestResult): void {
    const suiteKey = toProjectRelativePath(test.location.file);
    const suite = this.suiteResults.get(suiteKey) ?? {
      title: suiteKey,
      file: suiteKey,
      tests: [],
    };

    const mappedResult: DashboardTestResult = {
      title: test.title,
      status: this.mapStatus(result.status),
      duration: result.duration,
      error: result.error?.message,
      stack: result.error?.stack,
      retries: result.retry,
      project: test.parent.project()?.name,
      screenshotPath: result.attachments.find((a) => a.name === 'screenshot')?.path,
      tracePath: result.attachments.find((a) => a.name === 'trace')?.path,
    };

    suite.tests.push(mappedResult);
    this.suiteResults.set(suiteKey, suite);
  }

  public async onEnd(result: FullResult): Promise<void> {
    logger.info('Finished Playwright execution', {
      status: result.status,
      duration: new Date().getTime() - this.startTime.getTime(),
    });

    const payload: DashboardPayload = {
      project: this.runtimeConfig.projectName,
      env: this.runtimeConfig.environmentName,
      startTime: this.startTime.toISOString(),
      duration: new Date().getTime() - this.startTime.getTime(),
      status: result.status,
      suites: [...this.suiteResults.values()],
    };

    const dashboardUrlValue = this.runtimeConfig.dashboardUrl;

    if (!dashboardUrlValue) {
      logger.info('Skipping dashboard reporting because no DASHBOARD_URL is configured');
      return;
    }

    await new Promise<void>((resolve) => {
      const dashboardUrl = new URL(dashboardUrlValue);
      const payloadJson = JSON.stringify(payload);
      const transport = dashboardUrl.protocol === 'https:' ? https : http;
      const options = {
        hostname: dashboardUrl.hostname,
        port: dashboardUrl.port ? Number.parseInt(dashboardUrl.port, 10) : undefined,
        path: `${dashboardUrl.pathname}${dashboardUrl.search}`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payloadJson),
          ...(this.runtimeConfig.dashboardApiKey
            ? { 'x-api-key': this.runtimeConfig.dashboardApiKey }
            : {}),
        },
      };

      const req = transport.request(options, (res: IncomingMessage) => {
        let responseBody = '';
        res.on('data', (chunk: Buffer | string) => {
          const responseChunk = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
          responseBody += responseChunk;
        });
        res.on('end', () => {
          logger.info('Results sent to dashboard reporter endpoint', {
            statusCode: res.statusCode,
            responseBody,
          });
          resolve();
        });
      });

      req.on('error', (error) => {
        logger.error('Failed to send results to dashboard API', {
          message: error.message,
          dashboardUrl: dashboardUrlValue,
        });
        resolve();
      });

      req.write(payloadJson);
      req.end();
    });
  }

  private mapStatus(status: TestResult['status']): string {
    switch (status) {
      case 'passed':
        return 'passed';
      case 'skipped':
        return 'skipped';
      case 'timedOut':
        return 'failed';
      case 'interrupted':
        return 'blocked';
      default:
        return 'failed';
    }
  }
}

export default OneQADashboardReporter;
