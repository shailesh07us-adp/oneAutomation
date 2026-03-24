# P1 Features Implementation Guide

This document explains how to use the new P1 (Priority 1) features added to the oneAutomation framework for improved test reliability and stability.

## 1. Explicit Wait Helpers

The `WaitUtil` class provides explicit wait strategies to handle async operations properly.

### Basic Usage in Page Objects

```typescript
export class LoginPage extends BasePage {
  public async navigateAndWaitForForm(): Promise<void> {
    await this.page.goto(`${this.appContext.baseUrl}/login`);
    // Wait for page to fully load before interacting
    await this.wait.forPageLoad();
    
    // Wait for specific element to be visible
    await this.wait.forElementVisible(this.locators.emailInput);
  }

  public async fillFormWithWait(email: string, password: string): Promise<void> {
    // Wait for element to be stable before filling
    await this.wait.forElementStable(this.locators.emailInput);
    await this.locators.emailInput.fill(email);
    
    // Wait for password field visibility
    await this.wait.forElementVisible(this.locators.passwordInput);
    await this.locators.passwordInput.fill(password);
  }

  public async submitAndWaitForNav(): Promise<void> {
    await this.locators.signInButton.click();
    // Wait for URL change after submission
    await this.wait.forURL(/dashboard/);
  }
}
```

### Advanced Wait Scenarios

```typescript
// Wait for custom condition
await this.wait.forCondition(
  async () => {
    const banner = await this.locators.welcomeBanner.isVisible();
    return banner;
  },
  5000 // timeout
);

// Wait for specific text
await this.wait.forText('Welcome');

// Wait for element attribute
await this.wait.forCondition(
  async () => {
    const disabled = await this.locators.signInButton.getAttribute('disabled');
    return disabled === null; // enabled
  }
);
```

## 2. API Helpers

The `APIHelper` class provides request management with automatic retries and error handling.

### Setup in Fixtures

```typescript
// In your project fixture
import { APIHelper } from 'one-automation';

export const test = oneQATest.extend<ProjectFixtures>({
  apiHelper: async ({ appContext, request }, use) => {
    const api = new APIHelper(request, appContext.apiUrl);
    await use(api);
  },
});
```

### Using API Helper in Tests

```typescript
test('Create user via API', async ({ apiHelper, database }) => {
  // Create user data
  const userData = await database.getFactory().createUser({
    email: 'testuser@example.com',
  });

  // Make POST request with automatic retries
  const response = await apiHelper.post('/users', {
    email: userData.email,
    password: userData.password,
  });

  // Validate response
  apiHelper.assertSuccess(response);
  expect(response.status).toBe(201);
});

test('Fetch reports with retry', async ({ apiHelper }) => {
  const response = await apiHelper.get<ReportData[]>(
    '/reports',
    { retries: 5, timeout: 60000 }
  );

  apiHelper.assertStatus(response, 200);
  expect(response.body).toHaveLength(3);
});
```

## 3. Database Fixture for Test Data

The `DatabaseFixture` provides structured test data creation and automatic cleanup.

### Using Database Factory

```typescript
test('Login with test user', async ({ loginAction, database }) => {
  // Create test user
  const user = await database.getFactory().createUser({
    email: 'qa.engineer@example.com',
    role: 'user',
  });

  // Use created user
  await loginAction.authenticate(user.email, user.password);

  // Verify login
  await expect(loginPage.getWelcomeBanner()).toBeVisible();
  
  // No need to cleanup - automatic!
});

test('Setup multiple users', async ({ database }) => {
  // Create multiple users at once
  const users = await database.getFactory().createUsers(5);

  expect(users).toHaveLength(5);
  
  // All users cleaned up after test
});

test('Create related records', async ({ database }) => {
  const factory = database.getFactory();

  // Create user
  const user = await factory.createUser();

  // Create status
  const status = await factory.createStatus({
    name: 'ACTIVE',
  });

  // Create report linked to user
  const report = await factory.createReport({
    userId: user.id,
    status: status.value,
  });

  // All records automatically cleaned up
});
```

## 4. Automatic Screenshot/Trace on Failure

Screenshots and traces are automatically captured when tests fail.

### Accessing Failure Artifacts

Test failures automatically:
- ✅ Capture full-page screenshot
- ✅ Capture Playwright trace
- ✅ Capture browser console logs
- ✅ Attach to test report

These files are available in:
- Test reports
- CI/CD artifacts
- Playwright HTML report

### Configure Output in playwright.config.ts

```typescript
export default defineConfig({
  outputDir: './test-results',
  use: {
    trace: 'on-first-retry', // Recommended with failure capture
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
});
```

## Best Practices

### 1. Combine Wait + Custom Assertions

```typescript
export class LoginPage extends BasePage {
  public async verifySuccessfulLogin(): Promise<void> {
    // Wait for success indicator
    await this.wait.forElementVisible(this.locators.welcomeBanner);
    
    // Then assert with specific text
    const bannerText = await this.locators.welcomeBanner.textContent();
    expect(bannerText).toContain('Welcome');
  }
}
```

### 2. Use Database Factory for State Management

```typescript
test('Test report filtering', async ({ loginPage, database }) => {
  const factory = database.getFactory();
  
  // Setup test data
  const status = await factory.createStatus({ name: 'COMPLETED' });
  const reports = await Promise.all([
    factory.createReport({ status: status.value }),
    factory.createReport({ status: 'PENDING' }),
  ]);

  // Test filtering logic
  // All data cleaned up automatically
});
```

### 3. API + Database Coordination

```typescript
test('Sync API with Database', async ({ apiHelper, database }) => {
  // Create in DB first
  const user = await database.getFactory().createUser();

  // Sync to API
  await apiHelper.post('/users/sync', { userId: user.id });

  // Verify sync worked
  const response = await apiHelper.get(`/users/${user.id}`);
  expect(response.body.email).toBe(user.email);
});
```

## Configuration via Environment Variables

```bash
# Database configuration
DB_HOST=localhost
DB_PORT=5432
DB_USER=testuser
DB_PASSWORD=testpass
DB_NAME=testdb
DB_DIALECT=postgres

# API configuration
API_URL=https://api.example.com
API_TIMEOUT=30000
API_RETRIES=3
```

## Troubleshooting

### Issue: Database cleanup fails
- Ensure database connection is properly configured
- Check that test data wasn't manually deleted
- Review cleanup logs in test output

### Issue: Screenshots not captured
- Enable `screenshot: 'only-on-failure'` in playwright config
- Check filesystem permissions in output directory
- Verify sufficient disk space

### Issue: Wait timeouts
- Increase timeout value if app is legitimately slow
- Check browser console for errors
- Use `forCondition()` for custom wait logic

## Summary of P1 Features

| Feature | Purpose | Impact |
|---------|---------|--------|
| **WaitUtil** | Explicit timeout strategies | Eliminates race conditions |
| **APIHelper** | API request management | Reduces flakiness from transient errors |
| **DatabaseFixture** | Test data lifecycle | Ensures test isolation & cleanup |
| **Auto Screenshot/Trace** | Failure debugging | Faster root cause analysis |

All features work together to create a stable, maintainable test automation framework.
