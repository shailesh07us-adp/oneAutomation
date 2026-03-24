import { slugify } from './string.util';

export async function sleep(durationMs: number): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, durationMs);
  });
}

export function toIsoTimestamp(date = new Date()): string {
  return date.toISOString();
}

export function createRunId(prefix: string, now = new Date()): string {
  const safePrefix = slugify(prefix) || 'oneqa';
  const timestamp = now.toISOString().replace(/[-:.TZ]/g, '').slice(0, 14);
  const randomSuffix = Math.random().toString(36).slice(2, 8);

  return `${safePrefix}-${timestamp}-${randomSuffix}`;
}
