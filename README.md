# OneQA Playwright Baseline

`one-automation` is the reusable automation foundation that feature-team repositories consume through npm.

## Target model

- This repository owns the shared baseline only.
- Each product or feature team keeps its own dedicated test repository.
- Team repositories install this package and extend it with their own locators, pages, actions, services, fixtures, and tests.

## What the package exports

- `createOneQAConfig`: shared Playwright defaults for retries, reporters, timeouts, tracing, screenshots, and metadata
- `createDesktopProjects`: default Chromium, Firefox, and WebKit project definitions
- `oneQATest`: a base fixture exposing `runtimeConfig`, `runContext`, `appContext`, `testContext`, `accessibilityAuditor`, `securityAuditor`, and a logged `step(...)` helper
- `BasePage`: a common page superclass with built-in logging support
- `OneQADashboardReporter`: centralized execution reporting
- `resolveRuntimeConfig`, shared polling/env/url/string utilities, and shared reporting/context types

## Publishable package workflow

```bash
npm run build
npm run lint
npm run typecheck
npm run pack:check
```

## GitHub CI Setup

This repo now includes strict GitHub Actions for:

- multi-platform validation
- CodeQL
- dependency review
- package publishing on tags

To use the publish workflow in GitHub, configure:

- repository variable `ONE_AUTOMATION_NPM_REGISTRY`
- repository secret `ONE_AUTOMATION_NPM_TOKEN`

Actual remote repo creation and branch protection still need to be completed in GitHub after pushing this folder to a real remote.

The npm package publishes the built runtime, shared config exports, the central developer-workflow CLI, and this README.

It also exports centralized developer workflow assets:

- `one-automation/eslint`
- `one-automation/prettier`
- `one-automation/lint-staged`
- the `one-automation` CLI for formatting and installing commit-time hooks

## How feature teams consume it

Install the baseline in a dedicated project repository:

```bash
npm install --save-dev one-automation @playwright/test typescript
```

Then:

1. Create a project-level `playwright.config.ts` using `createOneQAConfig`.
2. Extend `one-automation/tsconfig.base.json` from the project `tsconfig.json`.
3. Re-export `one-automation/eslint` from the project `eslint.config.mjs`.
4. Add `prepare`, `format`, and `format:check` scripts that call the `one-automation` CLI.
5. Extend `oneQATest` with project-specific fixtures.
6. Keep product-specific locators, pages, actions, services, and test data inside the team repository.
7. Configure `ONEQA_API_URL`, `ONE_QA_PROJECT_KEY`, `ONEQA_PROJECT`, `APP_BASE_URL`, and `API_BASE_URL` per project and environment.

Example:

```json
{
  "extends": "one-automation/tsconfig.base.json",
  "include": ["src/**/*.ts", "tests/**/*.ts", "playwright.config.ts"]
}
```

```js
import baseConfig from 'one-automation/eslint';

export default [...baseConfig];
```

```json
{
  "scripts": {
    "prepare": "one-automation install-git-hooks",
    "format": "one-automation format --write .",
    "format:check": "one-automation format --check ."
  }
}
```

Utility helpers are also available from `one-automation/utils` for common framework needs such as env parsing, URL joining, slug creation, run IDs, polling, and timeout wrappers.

## Built-in quality audits

The baseline now ships with reusable nonfunctional auditors so teams can add accessibility and security assertions without rebuilding the same plumbing in every repo.

Example:

```ts
import { test } from '../src/fixtures/project.fixture';

test('Login page meets baseline accessibility and security expectations', async ({
  page,
  appContext,
  accessibilityAuditor,
  securityAuditor,
}) => {
  const loginUrl = `${appContext.baseUrl}/login`;

  await page.goto(loginUrl);

  await accessibilityAuditor.expectNoViolations({
    pageName: 'Login page',
  });

  await securityAuditor.expectBaseline({
    pageName: 'Login page',
    url: loginUrl,
  });
});
```

Accessibility coverage includes baseline checks for:

- missing `html[lang]`
- missing page title
- missing main landmark
- unlabeled form controls
- unnamed links and buttons
- images without alt text
- iframes without a title
- focusable elements hidden with `aria-hidden="true"`

Security coverage includes baseline checks for:

- required headers such as `Content-Security-Policy`, `X-Content-Type-Options`, `Referrer-Policy`, and `Permissions-Policy`
- missing clickjacking protection via `X-Frame-Options` or `frame-ancestors`
- session-like cookies missing `HttpOnly`, `Secure`, or safe `SameSite` combinations
- mixed-content references on HTTPS pages
- optional HTTPS enforcement in stricter environments

Project teams can supply dashboard credentials either through environment variables or directly in `createOneQAConfig(...)` runtime overrides:

```ts
import { createOneQAConfig } from 'one-automation';

export default createOneQAConfig({
  runtime: {
    dashboardApiKey: process.env.ONE_QA_PROJECT_KEY,
  },
});
```

## Starter repo

A real starter repository now lives at [`oneAutomation-starter-repo`](c:\Projects\oneQA\oneAutomation-starter-repo). Teams can clone that structure into a new dedicated repository and then replace the sample flows with their own product automation.

## Linting standards

The shared lint baseline is intentionally strict:

- type-aware TypeScript linting
- Playwright-specific test rules
- no floating promises
- no skipped or focused Playwright tests
- no mixed `await ... .then(...)` patterns
- files under `tests/` must use `.spec.*` naming
- file names cannot contain spaces

## Commit-time enforcement

`one-automation` also owns the central developer workflow:

- Prettier config lives in the package
- staged-file enforcement lives in the package
- the `prepare` script installs a centralized pre-commit hook into `.husky/pre-commit`
- the pre-commit hook runs package-owned `lint-staged` rules and then `npm run typecheck`

This keeps formatting and local commit enforcement in one place instead of letting each team drift.

## Runtime variables

The package reads runtime settings from `process.env`.

- `ONEQA_PROJECT`: logical project name shown in reporting
- `TEST_ENV`: environment label such as `qa`, `stage`, or `prod`
- `APP_BASE_URL`: base URL for the product under test
- `API_BASE_URL`: base API URL, defaulting to `${APP_BASE_URL}/api/`
- `ONEQA_API_URL`: optional centralized reporting endpoint
- `ONE_QA_PROJECT_KEY`: optional API key sent to the dashboard reporter as the `x-api-key` header
- `PW_HEADLESS`, `PW_RETRIES`, `PW_EXPECT_TIMEOUT`, `PW_ACTION_TIMEOUT`, `PW_NAVIGATION_TIMEOUT`: Playwright runtime tuning
