import { sleep } from './time.util';

export interface PollUntilOptions {
  timeoutMs?: number;
  intervalMs?: number;
  timeoutMessage?: string;
}

export async function pollUntil(
  predicate: () => Promise<boolean>,
  options: PollUntilOptions = {},
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 5_000;
  const intervalMs = options.intervalMs ?? 250;
  const timeoutAt = Date.now() + timeoutMs;

  const attempt = async (): Promise<void> => {
    if (await predicate()) {
      return;
    }

    if (Date.now() >= timeoutAt) {
      throw new Error(options.timeoutMessage ?? `Condition was not met within ${String(timeoutMs)}ms`);
    }

    await sleep(intervalMs);
    await attempt();
  };

  await attempt();
}

export async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  timeoutMessage = `Operation timed out after ${String(timeoutMs)}ms`,
): Promise<T> {
  return await new Promise<T>((resolve, reject) => {
    const timeoutHandle = setTimeout(() => {
      reject(new Error(timeoutMessage));
    }, timeoutMs);

    void operation.then(
      (value) => {
        clearTimeout(timeoutHandle);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timeoutHandle);
        reject(error instanceof Error ? error : new Error('Operation rejected without an Error'));
      },
    );
  });
}
