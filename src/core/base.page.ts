import type { Page } from '@playwright/test';

import type { AppContext } from '../types';
import type { Logger } from './logger';
import { logger } from './logger';
import { joinUrlSegments } from '../utils';
import { WaitUtil } from '../utils/wait.util';

export abstract class BasePage {
  protected readonly pageLogger: Logger;
  protected readonly wait: WaitUtil;

  protected constructor(
    protected readonly page: Page,
    protected readonly appContext: AppContext,
  ) {
    this.pageLogger = logger.child({
      page: this.constructor.name,
      runId: appContext.runId,
    });
    this.wait = new WaitUtil(page);
  }

  protected logInteraction(action: string, details?: Record<string, unknown>): void {
    this.pageLogger.info(action, details);
  }

  protected buildUrl(pathname = ''): string {
    return joinUrlSegments(this.appContext.baseUrl, pathname);
  }
}
