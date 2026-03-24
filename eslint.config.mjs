import js from '@eslint/js';
import importPlugin from 'eslint-plugin-import';
import playwright from 'eslint-plugin-playwright';
import promise from 'eslint-plugin-promise';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import path from 'node:path';

const typescriptFiles = ['**/*.ts'];
const lintedSourceFiles = ['**/*.{ts,tsx,js,jsx,mjs,cjs}'];
const playwrightFiles = ['tests/**/*.ts', '**/*.spec.ts', '**/*.test.ts'];
const apiFiles = ['tests/api/**/*.ts', '**/*.api.spec.ts', '**/services/**/*.ts'];
const pageObjectFiles = ['**/pages/**/*.ts'];
const allowedTimeFiles = [
  'src/core/logger.ts',
  'src/reporting/dashboard-reporter.ts',
  'src/utils/async.util.ts',
  'src/utils/time.util.ts',
];
const allowedConsoleFiles = ['src/core/logger.ts'];
const allowedEnvFiles = ['src/config/runtime-config.ts'];
const allowedHttpLiteralFiles = [
  'src/config/runtime-config.ts',
  'src/reporting/dashboard-reporter.ts',
];

function getPropertyName(property) {
  if (!property) {
    return null;
  }

  if (property.type === 'Identifier') {
    return property.name;
  }

  if (property.type === 'Literal' && typeof property.value === 'string') {
    return property.value;
  }

  return null;
}

function isIdentifier(node, name) {
  return node?.type === 'Identifier' && node.name === name;
}

function isExpectCall(node) {
  return node?.type === 'CallExpression' && isIdentifier(node.callee, 'expect');
}

function isLiteralLike(node) {
  if (!node) {
    return false;
  }

  if (node.type === 'Literal') {
    return true;
  }

  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return true;
  }

  return false;
}

function getStringValue(node) {
  if (!node) {
    return null;
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value;
  }

  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis.map((quasi) => quasi.value.cooked ?? '').join('');
  }

  return null;
}

function isTrivialExpect(node) {
  if (!isExpectCall(node?.callee?.object)) {
    return false;
  }

  const matcherName = getPropertyName(node.callee.property);
  const expectedArgument = node.arguments[0];
  const receivedArgument = node.callee.object.arguments[0];

  if (!matcherName || !isLiteralLike(receivedArgument)) {
    return false;
  }

  if (matcherName === 'toBe' && isLiteralLike(expectedArgument)) {
    return JSON.stringify(receivedArgument) === JSON.stringify(expectedArgument);
  }

  if (matcherName === 'toBeTruthy' || matcherName === 'toBeFalsy') {
    return receivedArgument.type === 'Literal';
  }

  return false;
}

function isLocatorCall(node) {
  return (
    node?.type === 'CallExpression' &&
    node.callee.type === 'MemberExpression' &&
    getPropertyName(node.callee.property) === 'locator'
  );
}

function isCssOrXpathSelector(value) {
  if (!value) {
    return false;
  }

  const trimmedValue = value.trim();

  if (trimmedValue.startsWith('//') || trimmedValue.startsWith('xpath=')) {
    return true;
  }

  if (
    /^(?:[#.]|\[|[a-z]+(?:\[|[#.:>+~\s]))/i.test(trimmedValue) &&
    !trimmedValue.startsWith('text=')
  ) {
    return true;
  }

  return false;
}

const oneAutomationPlugin = {
  rules: {
    'no-direct-process-env': {
      meta: {
        type: 'problem',
        messages: {
          noDirectProcessEnv:
            'Use typed runtime configuration instead of direct process.env access.',
        },
        schema: [],
      },
      create(context) {
        return {
          MemberExpression(node) {
            if (isIdentifier(node.object, 'process') && getPropertyName(node.property) === 'env') {
              context.report({
                node,
                messageId: 'noDirectProcessEnv',
              });
            }
          },
        };
      },
    },
    'no-hardcoded-env-literals': {
      meta: {
        type: 'problem',
        messages: {
          noHardcodedEnvLiteral:
            'Use typed configuration or test data factories instead of hardcoded URLs, tokens, or secrets.',
        },
        schema: [],
      },
      create(context) {
        const forbiddenPattern =
          /(https?:\/\/|bearer\s+[a-z0-9\-._~+/]+=*|api[_-]?key|secret|token)/i;

        function reportIfForbidden(node) {
          const value = getStringValue(node);

          if (value && forbiddenPattern.test(value)) {
            context.report({
              node,
              messageId: 'noHardcodedEnvLiteral',
            });
          }
        }

        return {
          Literal(node) {
            reportIfForbidden(node);
          },
          TemplateLiteral(node) {
            if (node.expressions.length === 0) {
              reportIfForbidden(node);
            }
          },
        };
      },
    },
    'no-response-ok': {
      meta: {
        type: 'problem',
        messages: {
          noResponseOk:
            'Do not use response.ok(); assert explicit response.status() values instead.',
        },
        schema: [],
      },
      create(context) {
        return {
          CallExpression(node) {
            if (
              node.callee.type === 'MemberExpression' &&
              getPropertyName(node.callee.property) === 'ok'
            ) {
              context.report({
                node,
                messageId: 'noResponseOk',
              });
            }
          },
        };
      },
    },
    'no-raw-response-json': {
      meta: {
        type: 'problem',
        messages: {
          noRawResponseJson:
            'Do not call response.json() directly; use a typed client or schema-aware wrapper.',
        },
        schema: [],
      },
      create(context) {
        return {
          CallExpression(node) {
            if (
              node.callee.type === 'MemberExpression' &&
              getPropertyName(node.callee.property) === 'json'
            ) {
              context.report({
                node,
                messageId: 'noRawResponseJson',
              });
            }
          },
        };
      },
    },
    'no-trivial-assertions': {
      meta: {
        type: 'problem',
        messages: {
          noTrivialAssertion:
            'Trivial assertions are not allowed; assert meaningful business behaviour instead.',
        },
        schema: [],
      },
      create(context) {
        return {
          CallExpression(node) {
            if (isTrivialExpect(node)) {
              context.report({
                node,
                messageId: 'noTrivialAssertion',
              });
            }
          },
        };
      },
    },
    'no-css-xpath-locators': {
      meta: {
        type: 'problem',
        messages: {
          noCssOrXpathSelector:
            'Use semantic Playwright selectors such as getByRole, getByLabel, or getByTestId instead of CSS/XPath.',
        },
        schema: [],
      },
      create(context) {
        return {
          CallExpression(node) {
            if (!isLocatorCall(node)) {
              return;
            }

            const selectorValue = getStringValue(node.arguments[0]);

            if (selectorValue && isCssOrXpathSelector(selectorValue)) {
              context.report({
                node,
                messageId: 'noCssOrXpathSelector',
              });
            }
          },
        };
      },
    },
    'test-file-name-convention': {
      meta: {
        type: 'problem',
        messages: {
          invalidTestFileName: 'Files inside tests/ must use the .spec.* naming convention.',
        },
        schema: [],
      },
      create(context) {
        return {
          Program(node) {
            const normalizedPath = context.filename.split(path.sep).join('/');

            if (!normalizedPath.includes('/tests/')) {
              return;
            }

            const fileName = path.basename(normalizedPath);

            if (!/\.spec\.[^.]+$/i.test(fileName)) {
              context.report({
                node,
                messageId: 'invalidTestFileName',
              });
            }
          },
        };
      },
    },
    'no-spaces-in-filename': {
      meta: {
        type: 'problem',
        messages: {
          fileNameHasSpaces: 'File names must not contain spaces.',
        },
        schema: [],
      },
      create(context) {
        return {
          Program(node) {
            const fileName = path.basename(context.filename);

            if (fileName.includes(' ')) {
              context.report({
                node,
                messageId: 'fileNameHasSpaces',
              });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/*.d.ts',
      '**/node_modules/**',
      '**/playwright-report/**',
      '**/test-results/**',
      '**/.next/**',
      '**/coverage/**',
    ],
  },
  js.configs.recommended,
  importPlugin.flatConfigs.recommended,
  importPlugin.flatConfigs.typescript,
  {
    rules: {
      'import/no-unresolved': 'off',
    },
  },
  {
    files: lintedSourceFiles,
    plugins: {
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      'one-automation/no-spaces-in-filename': 'error',
      'one-automation/test-file-name-convention': 'error',
    },
  },
  {
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
    },
  },
  ...tseslint.configs.strictTypeChecked.map((config) => ({
    ...config,
    files: typescriptFiles,
  })),
  ...tseslint.configs.stylisticTypeChecked.map((config) => ({
    ...config,
    files: typescriptFiles,
  })),
  {
    files: typescriptFiles,
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: process.cwd(),
      },
    },
    plugins: {
      promise,
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      '@typescript-eslint/await-thenable': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'inline-type-imports',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': [
        'error',
        {
          checksVoidReturn: {
            attributes: false,
          },
        },
      ],
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/require-await': 'error',
      'import/no-cycle': 'error',
      'import/no-unresolved': 'off',
      'no-await-in-loop': 'error',
      'no-console': [
        'error',
        {
          allow: ['warn', 'error'],
        },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'one-automation/dist/*',
            'one-automation/src/*',
            '../oneAutomation/src/*',
            '**/internal/*',
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'console',
          property: 'log',
          message: 'Use the structured framework logger instead of console.log.',
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "AwaitExpression > CallExpression[callee.property.name='then']",
          message: 'Do not mix async/await with Promise.then() in the same expression.',
        },
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: 'Use an injected clock instead of Date.now().',
        },
        {
          selector: 'NewExpression[callee.name="Date"]',
          message: 'Use an injected clock instead of new Date().',
        },
      ],
      'one-automation/no-direct-process-env': 'error',
      'one-automation/no-hardcoded-env-literals': 'error',
      'one-automation/no-trivial-assertions': 'error',
      'promise/prefer-await-to-then': 'off',
    },
    settings: {
      'import/resolver': {
        node: true,
      },
    },
  },
  {
    files: allowedConsoleFiles,
    rules: {
      'no-console': 'off',
      'no-restricted-properties': 'off',
    },
  },
  {
    files: allowedTimeFiles,
    rules: {
      'no-restricted-syntax': 'off',
    },
  },
  {
    files: [...allowedEnvFiles, 'src/playwright/create-oneqa-config.ts'],
    rules: {
      'one-automation/no-direct-process-env': 'off',
      'one-automation/no-hardcoded-env-literals': 'off',
    },
  },
  {
    files: allowedHttpLiteralFiles,
    rules: {
      'one-automation/no-hardcoded-env-literals': 'off',
    },
  },
  {
    files: playwrightFiles,
    ...playwright.configs['flat/recommended'],
    languageOptions: {
      ...playwright.configs['flat/recommended'].languageOptions,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...playwright.configs['flat/recommended'].languageOptions.globals,
      },
      parserOptions: {
        projectService: true,
        tsconfigRootDir: process.cwd(),
      },
    },
    plugins: {
      ...playwright.configs['flat/recommended'].plugins,
      promise,
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      ...playwright.configs['flat/recommended'].rules,
      'no-restricted-syntax': [
        'error',
        {
          selector: "AwaitExpression > CallExpression[callee.property.name='then']",
          message: 'Do not mix async/await with Promise.then() in the same expression.',
        },
        {
          selector: "CallExpression[callee.object.name='Promise'][callee.property.name='all']",
          message: 'Do not use Promise.all in tests; keep test flow deterministic.',
        },
        {
          selector: 'ForStatement',
          message: 'Avoid loops in tests; keep intent explicit and deterministic.',
        },
        {
          selector: 'ForOfStatement',
          message: 'Avoid loops in tests; keep intent explicit and deterministic.',
        },
        {
          selector: 'ForInStatement',
          message: 'Avoid loops in tests; keep intent explicit and deterministic.',
        },
        {
          selector: 'WhileStatement',
          message: 'Avoid loops in tests; keep intent explicit and deterministic.',
        },
        {
          selector: 'DoWhileStatement',
          message: 'Avoid loops in tests; keep intent explicit and deterministic.',
        },
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name='skip']",
          message: 'Do not skip tests without addressing the root cause.',
        },
        {
          selector: "CallExpression[callee.object.name='test'][callee.property.name='fail']",
          message: 'Avoid retry/fail masking patterns without framework-level justification.',
        },
      ],
      'one-automation/no-trivial-assertions': 'error',
      'playwright/expect-expect': [
        'error',
        {
          assertFunctionPatterns: ['.+\\.validate.+', 'validate.+'],
        },
      ],
      'playwright/missing-playwright-await': 'error',
      'playwright/no-conditional-expect': 'warn',
      'playwright/no-conditional-in-test': 'warn',
      'playwright/no-force-option': 'error',
      'playwright/no-page-pause': 'error',
      'playwright/no-skipped-test': 'error',
      'playwright/no-wait-for-timeout': 'error',
      'playwright/prefer-locator': 'error',
      'playwright/prefer-web-first-assertions': 'error',
      'promise/prefer-await-to-then': 'off',
    },
  },
  {
    files: apiFiles,
    plugins: {
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      'one-automation/no-response-ok': 'error',
      'one-automation/no-raw-response-json': 'error',
    },
  },
  {
    files: pageObjectFiles,
    plugins: {
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='expect']",
          message: 'Do not place assertions inside page objects.',
        },
      ],
    },
  },
  {
    files: ['**/locators/**/*.ts', '**/pages/**/*.ts', 'tests/**/*.ts'],
    plugins: {
      'one-automation': oneAutomationPlugin,
    },
    rules: {
      'one-automation/no-css-xpath-locators': 'error',
    },
  },
);
