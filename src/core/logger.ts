function buildTimestamp(): string {
  return new Date().toISOString();
}

function serialiseDetails(details?: Record<string, unknown>): string {
  if (!details || Object.keys(details).length === 0) {
    return '';
  }

  return ` ${JSON.stringify(details)}`;
}

class Logger {
  public constructor(private readonly context: Record<string, unknown> = {}) {}

  public child(context: Record<string, unknown>): Logger {
    return new Logger({
      ...this.context,
      ...context,
    });
  }

  public info(message: string, details?: Record<string, unknown>): void {
    console.log(`[${buildTimestamp()}] INFO ${message}${serialiseDetails(this.mergeDetails(details))}`);
  }

  public warn(message: string, details?: Record<string, unknown>): void {
    console.warn(`[${buildTimestamp()}] WARN ${message}${serialiseDetails(this.mergeDetails(details))}`);
  }

  public error(message: string, details?: Record<string, unknown>): void {
    console.error(
      `[${buildTimestamp()}] ERROR ${message}${serialiseDetails(this.mergeDetails(details))}`,
    );
  }

  private mergeDetails(details?: Record<string, unknown>): Record<string, unknown> | undefined {
    if (Object.keys(this.context).length === 0 && !details) {
      return undefined;
    }

    return {
      ...this.context,
      ...details,
    };
  }
}

export const logger = new Logger();
export type { Logger };
