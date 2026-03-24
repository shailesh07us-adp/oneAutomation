import type { APIRequestContext, BrowserContext } from '@playwright/test';

export interface APIResponse<T> {
  status: number;
  body: T;
  headers: Record<string, string>;
}

export interface APIRequestOptions {
  timeout?: number;
  retries?: number;
  headers?: Record<string, string>;
}

/**
 * Utility class for API interaction and validation
 * Handles common API patterns, retries, and error scenarios
 */
export class APIHelper {
  private readonly defaultTimeout = 30000;
  private readonly defaultRetries = 3;
  private readonly retryDelay = 1000;

  public constructor(
    private request: APIRequestContext,
    private baseURL: string,
  ) {}

  /**
   * Make GET request with automatic retries
   * @param endpoint - API endpoint path
   * @param options - Request options
   */
  public async get<T>(endpoint: string, options?: APIRequestOptions): Promise<APIResponse<T>> {
    return this.executeWithRetry(async () => {
      const response = await this.request.get(this.buildURL(endpoint), {
        timeout: options?.timeout ?? this.defaultTimeout,
        headers: options?.headers,
      });

      return {
        status: response.status(),
        body: (await response.json()) as T,
        headers: response.headers(),
      };
    }, options?.retries ?? this.defaultRetries);
  }

  /**
   * Make POST request with automatic retries
   * @param endpoint - API endpoint path
   * @param data - Request body
   * @param options - Request options
   */
  public async post<T>(
    endpoint: string,
    data: Record<string, unknown>,
    options?: APIRequestOptions,
  ): Promise<APIResponse<T>> {
    return this.executeWithRetry(async () => {
      const response = await this.request.post(this.buildURL(endpoint), {
        data,
        timeout: options?.timeout ?? this.defaultTimeout,
        headers: options?.headers,
      });

      return {
        status: response.status(),
        body: (await response.json()) as T,
        headers: response.headers(),
      };
    }, options?.retries ?? this.defaultRetries);
  }

  /**
   * Make PUT request with automatic retries
   * @param endpoint - API endpoint path
   * @param data - Request body
   * @param options - Request options
   */
  public async put<T>(
    endpoint: string,
    data: Record<string, unknown>,
    options?: APIRequestOptions,
  ): Promise<APIResponse<T>> {
    return this.executeWithRetry(async () => {
      const response = await this.request.put(this.buildURL(endpoint), {
        data,
        timeout: options?.timeout ?? this.defaultTimeout,
        headers: options?.headers,
      });

      return {
        status: response.status(),
        body: (await response.json()) as T,
        headers: response.headers(),
      };
    }, options?.retries ?? this.defaultRetries);
  }

  /**
   * Make DELETE request with automatic retries
   * @param endpoint - API endpoint path
   * @param options - Request options
   */
  public async delete<T>(endpoint: string, options?: APIRequestOptions): Promise<APIResponse<T>> {
    return this.executeWithRetry(async () => {
      const response = await this.request.delete(this.buildURL(endpoint), {
        timeout: options?.timeout ?? this.defaultTimeout,
        headers: options?.headers,
      });

      return {
        status: response.status(),
        body: (await response.json()) as T,
        headers: response.headers(),
      };
    }, options?.retries ?? this.defaultRetries);
  }

  /**
   * Assert that API response status is successful (2xx)
   * @param response - API response to validate
   */
  public assertSuccess(response: APIResponse<unknown>): void {
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `Expected successful status code (2xx) but got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  }

  /**
   * Assert specific status code
   * @param response - API response to validate
   * @param expectedStatus - Expected status code
   */
  public assertStatus(response: APIResponse<unknown>, expectedStatus: number): void {
    if (response.status !== expectedStatus) {
      throw new Error(
        `Expected status ${String(expectedStatus)} but got ${String(response.status)}: ${JSON.stringify(response.body)}`,
      );
    }
  }

  /**
   * Set up basic request routing for API endpoints
   * For advanced mocking, use Playwright's built-in route() API directly
   * @param _context - Browser context for request interception
   * @param _endpoint - Endpoint pattern to intercept
   */
  public async setupRouting(
    _context: BrowserContext,
    _endpoint: string | RegExp,
  ): Promise<void> {
    // This is a placeholder for route setup
    // Use context.route() directly in tests for actual mocking
    // Note: Placeholder implementation - extend with actual route handlers
  }

  /**
   * Clear all request mocks/intercepts
   * @param context - Browser context
   */
  public async clearMocks(context: BrowserContext): Promise<void> {
    await context.clearCookies();
  }

  /**
   * Set auth token for all subsequent requests
   * @param context - Browser context
   * @param token - Authorization token (should be retrieved from secure configuration)
   */
  public async setAuthToken(context: BrowserContext, token: string): Promise<void> {
    // Store token in localStorage for persistent session
    // Note: Ensure token is sourced from secure configuration, not hardcoded
    await context.addInitScript(
      (tokenValue: string) => {
        // Store in localStorage (adjust key based on your app's auth implementation)
        // This is for test automation purposes - not for production use
        window.localStorage.setItem('auth_token', tokenValue);
      },
      token,
    );
  }

  private async executeWithRetry<T>(
    operation: () => Promise<T>,
    retries: number,
  ): Promise<T> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await operation();  // eslint-disable-line no-await-in-loop
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        if (attempt < retries) {
          // eslint-disable-next-line no-await-in-loop
          await this.delay(this.retryDelay * (attempt + 1));
        }
      }
    }

    throw lastError ?? new Error('API request failed');
  }

  private buildURL(endpoint: string): string {
    return endpoint.startsWith('http') ? endpoint : `${this.baseURL}${endpoint}`;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
