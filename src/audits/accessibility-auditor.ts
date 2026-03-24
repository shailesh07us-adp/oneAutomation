import { expect, type Page } from '@playwright/test';

import { logger, type Logger } from '../core/logger';
import { toIsoTimestamp } from '../utils';

export type AccessibilitySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface AccessibilityViolation {
  id: string;
  severity: AccessibilitySeverity;
  message: string;
  selector?: string;
  help?: string;
}

export interface AccessibilityAuditOptions {
  pageName?: string;
  scope?: string;
  allowedViolationIds?: string[];
  requireHtmlLang?: boolean;
  requireMainLandmark?: boolean;
}

export interface AccessibilityAuditResult {
  url: string;
  checkedAt: string;
  violations: AccessibilityViolation[];
}

export class AccessibilityAuditor {
  public constructor(
    private readonly page: Page,
    private readonly pageLogger: Logger = logger.child({ component: 'AccessibilityAuditor' }),
  ) {}

  public async scan(options: AccessibilityAuditOptions = {}): Promise<AccessibilityAuditResult> {
    const {
      allowedViolationIds = [],
      requireHtmlLang = true,
      requireMainLandmark = true,
      scope,
    } = options;
    const rawViolations = await this.page.evaluate(
      ({ scope: scopeSelector, requireHtmlLang: requireLang, requireMainLandmark: requireMain }) => {
        const violations: AccessibilityViolation[] = [];
        const root =
          scopeSelector && scopeSelector.trim().length > 0
            ? document.querySelector(scopeSelector)
            : document.body;

        if (!root) {
          violations.push({
            id: 'scope-not-found',
            severity: 'critical',
            message: `Could not find accessibility scan scope "${scopeSelector ?? 'document.body'}".`,
          });

          return violations;
        }

        const describeElement = (element: Element): string => {
          const htmlElement = element as HTMLElement;
          const segments = [element.tagName.toLowerCase()];

          if (htmlElement.id) {
            segments.push(`#${htmlElement.id}`);
          }

          const name = htmlElement.getAttribute('name');
          if (name) {
            segments.push(`[name="${name}"]`);
          }

          const testId = htmlElement.getAttribute('data-testid');
          if (testId) {
            segments.push(`[data-testid="${testId}"]`);
          }

          return segments.join('');
        };

        const readLabelledText = (element: HTMLElement): string => {
          const labelledBy = element.getAttribute('aria-labelledby');

          if (!labelledBy) {
            return '';
          }

          return labelledBy
            .split(/\s+/)
            .map((id) => {
              const labelledElement = document.getElementById(id);
              const labelledText = labelledElement?.textContent ?? '';

              return labelledText.trim();
            })
            .filter(Boolean)
            .join(' ');
        };

        const hasAccessibleName = (element: HTMLElement): boolean => {
          const ariaLabel = element.getAttribute('aria-label')?.trim();
          const labelledText = readLabelledText(element);
          const title = element.getAttribute('title')?.trim();
          const text = element.textContent.trim();

          return [ariaLabel, labelledText, title, text].some(
            (value) => typeof value === 'string' && value.length > 0,
          );
        };

        const hasAssociatedLabel = (element: HTMLElement): boolean => {
          const id = element.getAttribute('id');
          const ariaLabel = element.getAttribute('aria-label')?.trim();
          const labelledText = readLabelledText(element);
          const title = element.getAttribute('title')?.trim();
          const placeholder = element.getAttribute('placeholder')?.trim();

          if (ariaLabel || labelledText || title) {
            return true;
          }

          if (element.closest('label')) {
            return true;
          }

          if (id && document.querySelector(`label[for="${id}"]`)) {
            return true;
          }

          return Boolean(placeholder);
        };

        const pushViolation = (violation: AccessibilityViolation): void => {
          violations.push(violation);
        };

        if (requireLang && !document.documentElement.lang.trim()) {
          pushViolation({
            id: 'document-lang',
            severity: 'high',
            message: 'The page is missing a lang attribute on the html element.',
            selector: 'html',
            help: 'Add a meaningful html[lang] value such as "en".',
          });
        }

        if (!document.title.trim()) {
          pushViolation({
            id: 'page-title',
            severity: 'high',
            message: 'The page does not expose a document title.',
            selector: 'title',
            help: 'Set a unique and descriptive document.title for each route.',
          });
        }

        if (requireMain && !root.querySelector('main, [role="main"]')) {
          pushViolation({
            id: 'main-landmark',
            severity: 'medium',
            message: 'The scanned page does not expose a main landmark.',
            selector: scopeSelector ?? 'body',
            help: 'Wrap the primary page content in <main> or set role="main".',
          });
        }

        for (const image of Array.from(root.querySelectorAll('img'))) {
          const alt = image.getAttribute('alt');
          if (alt === null || alt.trim().length === 0) {
            pushViolation({
              id: 'image-alt',
              severity: 'high',
              message: 'Image is missing alternative text.',
              selector: describeElement(image),
              help: 'Provide descriptive alt text or alt="" for decorative images.',
            });
          }
        }

        for (const frame of Array.from(root.querySelectorAll('iframe'))) {
          const title = frame.getAttribute('title');
          if (!title || title.trim().length === 0) {
            pushViolation({
              id: 'iframe-title',
              severity: 'medium',
              message: 'Iframe is missing a title attribute.',
              selector: describeElement(frame),
              help: 'Add a concise iframe title so assistive technology can describe it.',
            });
          }
        }

        for (const formControl of Array.from(root.querySelectorAll('input, select, textarea'))) {
          const control = formControl as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
          if (control instanceof HTMLInputElement && control.type === 'hidden') {
            continue;
          }

          if (!hasAssociatedLabel(control)) {
            pushViolation({
              id: 'form-control-label',
              severity: 'high',
              message: 'Form control is missing an accessible label.',
              selector: describeElement(control),
              help: 'Associate the control with a visible label or add aria-label/aria-labelledby.',
            });
          }
        }

        for (const button of Array.from(root.querySelectorAll('button, [role="button"]'))) {
          if (!hasAccessibleName(button as HTMLElement)) {
            pushViolation({
              id: 'button-name',
              severity: 'high',
              message: 'Button-like element is missing an accessible name.',
              selector: describeElement(button),
              help: 'Add visible text or aria-label/aria-labelledby.',
            });
          }
        }

        for (const link of Array.from(root.querySelectorAll('a[href]'))) {
          if (!hasAccessibleName(link as HTMLElement)) {
            pushViolation({
              id: 'link-name',
              severity: 'high',
              message: 'Link is missing an accessible name.',
              selector: describeElement(link),
              help: 'Add visible link text or aria-label/aria-labelledby.',
            });
          }
        }

        for (const focusableElement of Array.from(
          root.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]'),
        )) {
          const ariaHidden = focusableElement.getAttribute('aria-hidden');
          const tabIndex = focusableElement.getAttribute('tabindex');
          const parsedTabIndex = tabIndex ? Number.parseInt(tabIndex, 10) : undefined;

          if (ariaHidden === 'true' && (parsedTabIndex === undefined || parsedTabIndex >= 0)) {
            pushViolation({
              id: 'aria-hidden-focusable',
              severity: 'critical',
              message: 'Focusable element is hidden from assistive technology with aria-hidden="true".',
              selector: describeElement(focusableElement),
              help: 'Remove aria-hidden or make the element unfocusable.',
            });
          }
        }

        return violations;
      },
      {
        scope,
        requireHtmlLang,
        requireMainLandmark,
      },
    );

    const violations = rawViolations.filter(
      (violation) => !allowedViolationIds.includes(violation.id),
    );
    const result = {
      url: this.page.url(),
      checkedAt: toIsoTimestamp(),
      violations,
    } satisfies AccessibilityAuditResult;

    this.pageLogger.info('Completed accessibility audit', {
      url: result.url,
      violations: result.violations.length,
      scope: scope ?? 'document.body',
    });

    return result;
  }

  public async expectNoViolations(options: AccessibilityAuditOptions = {}): Promise<void> {
    const result = await this.scan(options);
    const pageName = options.pageName ?? 'Current page';

    expect(
      result.violations,
      `${pageName} accessibility audit failed:\n${this.formatViolations(result.violations)}`,
    ).toEqual([]);
  }

  private formatViolations(violations: AccessibilityViolation[]): string {
    if (violations.length === 0) {
      return 'No accessibility violations detected.';
    }

    return violations
      .map((violation) => {
        const selector = violation.selector ? ` (${violation.selector})` : '';
        const help = violation.help ? ` Help: ${violation.help}` : '';

        return `- [${violation.severity}] ${violation.id}: ${violation.message}${selector}.${help}`;
      })
      .join('\n');
  }
}
