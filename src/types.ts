export interface AppContext {
  projectName: string;
  environmentName: string;
  baseUrl: string;
  apiUrl: string;
  dashboardUrl?: string;
  runId: string;
}

export interface RunContext {
  runId: string;
  workerIndex: number;
  startedAt: string;
}

export interface TestContext {
  runId: string;
  testId: string;
  filePath: string;
  outputDir: string;
  retry: number;
  title: string;
  titlePath: string[];
}

export interface DashboardTestResult {
  title: string;
  status: string;
  duration: number;
  error?: string;
  stack?: string;
  retries: number;
  project?: string;
  screenshotPath?: string;
  tracePath?: string;
}

export interface DashboardSuiteResult {
  title: string;
  file: string;
  tests: DashboardTestResult[];
}

export interface DashboardPayload {
  project: string;
  env: string;
  startTime: string;
  duration: number;
  status: string;
  suites: DashboardSuiteResult[];
}
