import {
  ensureTrailingSlash,
  normaliseBaseUrl,
  readBooleanEnv,
  readNumberEnv,
  readStringEnv,
} from '../utils';

export interface RuntimeConfig {
  projectName: string;
  environmentName: string;
  baseUrl: string;
  apiUrl: string;
  dashboardUrl?: string;
  dashboardApiKey?: string;
  headless: boolean;
  retries: number;
  workers?: number;
  expectTimeoutMs: number;
  actionTimeoutMs: number;
  navigationTimeoutMs: number;
}

export interface RuntimeConfigOverrides extends Partial<RuntimeConfig> {
  env?: NodeJS.ProcessEnv;
}

export function resolveRuntimeConfig(overrides: RuntimeConfigOverrides = {}): RuntimeConfig {
  const env = overrides.env ?? process.env;
  const resolvedBaseUrl =
    overrides.baseUrl ?? readStringEnv(env, 'APP_BASE_URL', { fallback: 'http://127.0.0.1' });
  const resolvedProjectName =
    overrides.projectName ??
    readStringEnv(env, 'ONEQA_PROJECT', { fallback: 'OneQA Playwright Project' });
  const resolvedEnvironmentName =
    overrides.environmentName ?? readStringEnv(env, 'TEST_ENV', { fallback: 'qa' });
  const baseUrl = normaliseBaseUrl(resolvedBaseUrl ?? 'http://127.0.0.1');
  const configuredApiUrl = overrides.apiUrl ?? readStringEnv(env, 'API_BASE_URL');
  const apiUrl = overrides.apiUrl
    ? ensureTrailingSlash(normaliseBaseUrl(overrides.apiUrl))
    : configuredApiUrl
      ? ensureTrailingSlash(normaliseBaseUrl(configuredApiUrl))
      : `${baseUrl}/api/`;

  return {
    projectName: resolvedProjectName ?? 'OneQA Playwright Project',
    environmentName: resolvedEnvironmentName ?? 'qa',
    baseUrl,
    apiUrl,
    dashboardUrl: overrides.dashboardUrl ?? readStringEnv(env, 'ONEQA_API_URL'),
    dashboardApiKey: overrides.dashboardApiKey ?? readStringEnv(env, 'ONE_QA_PROJECT_KEY'),
    headless: overrides.headless ?? readBooleanEnv(env, 'PW_HEADLESS', { fallback: true }),
    retries: overrides.retries ?? readNumberEnv(env, 'PW_RETRIES', { fallback: env.CI ? 2 : 0, min: 0 }),
    workers: overrides.workers ?? (env.CI ? 1 : undefined),
    expectTimeoutMs:
      overrides.expectTimeoutMs ??
      readNumberEnv(env, 'PW_EXPECT_TIMEOUT', { fallback: 10_000, min: 1 }),
    actionTimeoutMs:
      overrides.actionTimeoutMs ??
      readNumberEnv(env, 'PW_ACTION_TIMEOUT', { fallback: 15_000, min: 1 }),
    navigationTimeoutMs:
      overrides.navigationTimeoutMs ??
      readNumberEnv(env, 'PW_NAVIGATION_TIMEOUT', { fallback: 30_000, min: 1 }),
  };
}
