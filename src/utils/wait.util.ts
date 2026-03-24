import type { Page, Locator } from '@playwright/test';

/**
 * Utility class for explicit wait strategies
 * Improves test reliability by handling async operations
 */
export class WaitUtil {
  private readonly defaultTimeout = 30000;

  public constructor(private page: Page) {}

  /**
   * Wait for page to be fully loaded
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forPageLoad(timeout = this.defaultTimeout): Promise<void> {
    await this.page.waitForLoadState('networkidle', { timeout });
  }

  /**
   * Wait for DOM to be stable (no animations)
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forDOMStability(timeout = this.defaultTimeout): Promise<void> {
    await this.page.waitForLoadState('domcontentloaded', { timeout });
  }

  /**
   * Wait for element to be visible with custom timeout
   * @param locator - Element to wait for
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forElementVisible(locator: Locator, timeout = this.defaultTimeout): Promise<void> {
    await locator.waitFor({ state: 'visible', timeout });
  }

  /**
   * Wait for element to be hidden
   * @param locator - Element to wait for
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forElementHidden(locator: Locator, timeout = this.defaultTimeout): Promise<void> {
    await locator.waitFor({ state: 'hidden', timeout });
  }

  /**
   * Wait for element to be attached to DOM
   * @param locator - Element to wait for
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forElementAttached(locator: Locator, timeout = this.defaultTimeout): Promise<void> {
    await locator.waitFor({ state: 'attached', timeout });
  }

  /**
   * Wait for element to be in a stable state (not changing)
   * @param locator - Element to check
   * @param stabilityCheckMs - Time to verify stability
   */
  public async forElementStable(
    locator: Locator,
    stabilityCheckMs = 500,
  ): Promise<void> {
    const box1 = await locator.boundingBox();
    await this.page.waitForTimeout(stabilityCheckMs);
    const box2 = await locator.boundingBox();

    if (JSON.stringify(box1) !== JSON.stringify(box2)) {
      throw new Error('Element is not stable - position changed');
    }
  }

  /**
   * Wait for network requests to complete
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forNetworkIdle(timeout = this.defaultTimeout): Promise<void> {
    await this.page.waitForLoadState('networkidle', { timeout });
  }

  /**
   * Wait for a specific text to appear on page
   * @param text - Text to search for
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forText(text: string, timeout = this.defaultTimeout): Promise<void> {
    await this.page.locator(`text=${text}`).waitFor({ timeout });
  }

  /**
   * Wait for function to return true
   * @param condition - Async function that returns boolean
   * @param timeout - Maximum wait time in milliseconds
   * @param pollInterval - How often to check condition in milliseconds
   */
  public async forCondition(
    condition: () => Promise<boolean>,
    timeout = this.defaultTimeout,
    pollInterval = 500,
  ): Promise<void> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      if (await condition()) {
        return;
      }
      await this.page.waitForTimeout(pollInterval);
    }

    throw new Error(`Condition not met within ${timeout}ms`);
  }

  /**
   * Wait for URL to match pattern
   * @param pattern - URL pattern to match
   * @param timeout - Maximum wait time in milliseconds
   */
  public async forURL(pattern: string | RegExp, timeout = this.defaultTimeout): Promise<void> {
    await this.page.waitForURL(pattern, { timeout });
  }

  /**
   * Wait for function result (e.g., API call to return data)
   * @param fn - Async function to execute repeatedly
   * @param timeout - Maximum wait time in milliseconds
   * @param pollInterval - How often to retry in milliseconds
   */
  public async forPromise<T>(
    fn: () => Promise<T>,
    timeout = this.defaultTimeout,
    pollInterval = 500,
  ): Promise<T> {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        return await fn();
      } catch {
        if (Date.now() - startTime >= timeout) {
          throw new Error(`Promise condition not met within ${timeout}ms`);
        }
        await this.page.waitForTimeout(pollInterval);
      }
    }

    throw new Error(`Promise condition not met within ${timeout}ms`);
  }
}
