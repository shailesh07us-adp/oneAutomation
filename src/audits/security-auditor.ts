import { expect, type APIRequestContext, type APIResponse, type Page, type Response } from '@playwright/test';

import { logger, type Logger } from '../core/logger';
import { toIsoTimestamp } from '../utils';

export type SecuritySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface SecurityFinding {
  id: string;
  severity: SecuritySeverity;
  message: string;
  observedValue?: string;
  recommendation?: string;
}

export interface SecurityAuditOptions {
  pageName?: string;
  url?: string;
  response?: APIResponse | Response | null;
  requireHttps?: boolean;
  requiredHeaders?: string[];
  allowedFindingIds?: string[];
  sessionCookieNamePatterns?: RegExp[];
}

export interface SecurityAuditResult {
  url: string;
  checkedAt: string;
  status?: number;
  headers: Record<string, string>;
  findings: SecurityFinding[];
}

const defaultRequiredHeaders = [
  'content-security-policy',
  'x-content-type-options',
  'referrer-policy',
  'permissions-policy',
] as const;

const defaultSessionCookiePatterns = [/session/i, /auth/i, /token/i, /jwt/i];

export class SecurityAuditor {
  public constructor(
    private readonly page: Page,
    private readonly request: APIRequestContext,
    private readonly pageLogger: Logger = logger.child({ component: 'SecurityAuditor' }),
  ) {}

  public async scan(options: SecurityAuditOptions = {}): Promise<SecurityAuditResult> {
    const url = options.url ?? this.page.url();
    const currentUrl = new URL(url);
    const isHttps = currentUrl.protocol === 'https:';
    const isHttp = currentUrl.protocol === 'http:';

    expect(url, 'Navigate to a page or provide SecurityAuditOptions.url before running a security audit.').not.toBe('');

    const response = options.response ?? (await this.request.get(url, { failOnStatusCode: false }));
    const headers = this.normaliseHeaders(response.headers());
    const findings: SecurityFinding[] = [];
    const requiredHeaders = options.requiredHeaders ?? [...defaultRequiredHeaders];
    const allowedFindingIds = options.allowedFindingIds ?? [];
    const requireHttps = options.requireHttps ?? false;
    const sessionCookiePatterns = options.sessionCookieNamePatterns ?? defaultSessionCookiePatterns;

    if (requireHttps && isHttp) {
      findings.push({
        id: 'https-required',
        severity: 'high',
        message: 'Page is served over HTTP instead of HTTPS.',
        observedValue: url,
        recommendation: 'Use HTTPS for the application under test in shared or production-like environments.',
      });
    }

    for (const headerName of requiredHeaders) {
      const headerValue = headers[headerName.toLowerCase()];

      if (!headerValue) {
        findings.push({
          id: `missing-header:${headerName.toLowerCase()}`,
          severity: this.headerSeverity(headerName),
          message: `Required security header "${headerName}" is missing.`,
          recommendation: this.headerRecommendation(headerName),
        });
      }
    }

    const xContentTypeOptions = headers['x-content-type-options'];
    if (xContentTypeOptions && xContentTypeOptions.toLowerCase() !== 'nosniff') {
      findings.push({
        id: 'invalid-header:x-content-type-options',
        severity: 'medium',
        message: 'x-content-type-options should be set to "nosniff".',
        observedValue: xContentTypeOptions,
        recommendation: 'Set X-Content-Type-Options to nosniff.',
      });
    }

    if (!headers['x-frame-options'] && !this.hasFrameAncestorsDirective(headers['content-security-policy'])) {
      findings.push({
        id: 'clickjacking-protection',
        severity: 'medium',
        message: 'Page is missing clickjacking protection headers.',
        recommendation: 'Set X-Frame-Options or define frame-ancestors in Content-Security-Policy.',
      });
    }

    if (isHttps && !headers['strict-transport-security']) {
      findings.push({
        id: 'missing-header:strict-transport-security',
        severity: 'medium',
        message: 'HTTPS page is missing the Strict-Transport-Security header.',
        recommendation: 'Set Strict-Transport-Security for HTTPS deployments.',
      });
    }

    const cookies = await this.page.context().cookies([url]);
    for (const cookie of cookies) {
      if (!sessionCookiePatterns.some((pattern) => pattern.test(cookie.name))) {
        continue;
      }

      if (!cookie.httpOnly) {
        findings.push({
          id: `session-cookie:http-only:${cookie.name}`,
          severity: 'high',
          message: `Session-like cookie "${cookie.name}" is readable from JavaScript.`,
          recommendation: 'Mark session cookies as HttpOnly.',
        });
      }

      if (isHttps && !cookie.secure) {
        findings.push({
          id: `session-cookie:secure:${cookie.name}`,
          severity: 'high',
          message: `Session-like cookie "${cookie.name}" is missing the Secure attribute.`,
          recommendation: 'Mark session cookies as Secure when serving traffic over HTTPS.',
        });
      }

      if (cookie.sameSite === 'None' && !cookie.secure) {
        findings.push({
          id: `session-cookie:same-site:${cookie.name}`,
          severity: 'medium',
          message: `Session-like cookie "${cookie.name}" uses SameSite=None without Secure.`,
          recommendation: 'Use Secure when SameSite=None is required.',
        });
      }
    }

    const insecureResourceUrls = await this.page.evaluate(() => {
      if (window.location.protocol !== 'https:') {
        return [];
      }

      const resourceUrls = new Set<string>();
      for (const element of Array.from(document.querySelectorAll<HTMLElement>('[src], [href]'))) {
        const candidate = element.getAttribute('src') ?? element.getAttribute('href');
        const protocol = candidate ? new URL(candidate, window.location.origin).protocol : null;
        if (protocol === 'http:') {
          resourceUrls.add(candidate ?? '');
        }
      }

      return [...resourceUrls];
    });

    for (const insecureResourceUrl of insecureResourceUrls) {
      findings.push({
        id: 'mixed-content',
        severity: 'high',
        message: 'HTTPS page references an insecure HTTP resource.',
        observedValue: insecureResourceUrl,
        recommendation: 'Serve every referenced asset over HTTPS.',
      });
    }

    const filteredFindings = findings.filter((finding) => !allowedFindingIds.includes(finding.id));
    const result = {
      url,
      checkedAt: toIsoTimestamp(),
      status: response.status(),
      headers,
      findings: filteredFindings,
    } satisfies SecurityAuditResult;

    this.pageLogger.info('Completed security audit', {
      url: result.url,
      findings: result.findings.length,
      status: result.status,
    });

    return result;
  }

  public async expectBaseline(options: SecurityAuditOptions = {}): Promise<void> {
    const result = await this.scan(options);
    const pageName = options.pageName ?? 'Current page';

    expect(
      result.findings,
      `${pageName} security audit failed:\n${this.formatFindings(result.findings)}`,
    ).toEqual([]);
  }

  private normaliseHeaders(headers: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
      Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
    );
  }

  private hasFrameAncestorsDirective(contentSecurityPolicy?: string): boolean {
    if (!contentSecurityPolicy) {
      return false;
    }

    return contentSecurityPolicy
      .split(';')
      .some((directive) => directive.trim().toLowerCase().startsWith('frame-ancestors'));
  }

  private headerSeverity(headerName: string): SecuritySeverity {
    switch (headerName.toLowerCase()) {
      case 'content-security-policy':
      case 'x-content-type-options':
        return 'high';
      case 'referrer-policy':
      case 'permissions-policy':
        return 'medium';
      default:
        return 'low';
    }
  }

  private headerRecommendation(headerName: string): string {
    switch (headerName.toLowerCase()) {
      case 'content-security-policy':
        return 'Define a Content-Security-Policy that restricts script, style, frame, and asset origins.';
      case 'x-content-type-options':
        return 'Set X-Content-Type-Options to nosniff.';
      case 'referrer-policy':
        return 'Set Referrer-Policy to reduce leakage of internal URLs and sensitive values.';
      case 'permissions-policy':
        return 'Set Permissions-Policy to explicitly disable unneeded browser capabilities.';
      default:
        return `Set the ${headerName} response header.`;
    }
  }

  private formatFindings(findings: SecurityFinding[]): string {
    if (findings.length === 0) {
      return 'No security findings detected.';
    }

    return findings
      .map((finding) => {
        const observedValue = finding.observedValue ? ` Observed: ${finding.observedValue}.` : '';
        const recommendation = finding.recommendation
          ? ` Recommendation: ${finding.recommendation}`
          : '';

        return `- [${finding.severity}] ${finding.id}: ${finding.message}.${observedValue}${recommendation}`;
      })
      .join('\n');
  }
}
