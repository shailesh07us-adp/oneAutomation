import type { TestInfo } from '@playwright/test';

import { toProjectRelativePath } from '../core/path.util';
import type { RunContext, TestContext } from '../types';
import { slugify } from './string.util';

export function buildTestId(runId: string, testInfo: TestInfo): string {
  const titlePath = testInfo.titlePath.filter((segment: string) => segment !== '');
  const joinedTitle = titlePath.join('-');
  const slug = slugify(joinedTitle) || 'test';

  return `${runId}-${slug}`;
}

export function buildTestContext(runContext: RunContext, testInfo: TestInfo): TestContext {
  return {
    runId: runContext.runId,
    testId: buildTestId(runContext.runId, testInfo),
    filePath: toProjectRelativePath(testInfo.file),
    outputDir: toProjectRelativePath(testInfo.outputDir),
    retry: testInfo.retry,
    title: testInfo.title,
    titlePath: testInfo.titlePath.filter((segment: string) => segment !== ''),
  };
}
