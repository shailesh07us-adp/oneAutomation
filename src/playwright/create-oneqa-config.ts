import {
  defineConfig,
  devices,
  type PlaywrightTestConfig,
  type Project,
  type ReporterDescription,
} from '@playwright/test';

import { resolveRuntimeConfig, type RuntimeConfigOverrides } from '../config/runtime-config';
import { resolveDashboardReporter } from '../reporting/resolve-dashboard-reporter';

export interface CreateOneQAConfigOptions {
  runtime?: RuntimeConfigOverrides;
  config?: PlaywrightTestConfig;
  includeDashboardReporter?: boolean;
}

export function createDesktopProjects(): Project[] {
  return [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
  ];
}

export function createOneQAConfig(options: CreateOneQAConfigOptions = {}): PlaywrightTestConfig {
  const runtimeConfig = resolveRuntimeConfig(options.runtime);
  const config = options.config ?? {};
  const {
    expect: expectConfig,
    metadata: metadataConfig,
    reporter: reporterConfig,
    use: useConfig,
    projects,
    ...restConfig
  } = config;
  const defaultReporters: ReporterDescription[] = [['list'], ['html', { open: 'never' }]];
  const reporters = (reporterConfig as ReporterDescription[] | undefined) ?? defaultReporters;

  const reporter: ReporterDescription[] =
    options.includeDashboardReporter === false
      ? reporters
      : [...reporters, [resolveDashboardReporter(), options.runtime ?? {}]];

  return defineConfig({
    testDir: './tests',
    outputDir: './test-results',
    timeout: 60_000,
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: runtimeConfig.retries,
    workers: runtimeConfig.workers,
    reportSlowTests: {
      max: 10,
      threshold: 15_000,
    },
    expect: {
      timeout: runtimeConfig.expectTimeoutMs,
      ...expectConfig,
    },
    metadata: {
      project: runtimeConfig.projectName,
      environment: runtimeConfig.environmentName,
      ...metadataConfig,
    },
    reporter,
    use: {
      headless: runtimeConfig.headless,
      actionTimeout: runtimeConfig.actionTimeoutMs,
      navigationTimeout: runtimeConfig.navigationTimeoutMs,
      trace: 'retain-on-failure',
      screenshot: 'only-on-failure',
      video: 'retain-on-failure',
      ...useConfig,
    },
    projects: projects ?? createDesktopProjects(),
    ...restConfig,
  });
}
