export interface ReadStringEnvOptions {
  fallback?: string;
  trim?: boolean;
  allowEmpty?: boolean;
}

export interface ReadNumberEnvOptions {
  fallback?: number;
  min?: number;
  max?: number;
}

export interface ReadBooleanEnvOptions {
  fallback?: boolean;
}

export function readStringEnv(
  env: NodeJS.ProcessEnv,
  name: string,
  options: ReadStringEnvOptions = {},
): string | undefined {
  const rawValue = env[name];

  if (rawValue === undefined) {
    return options.fallback;
  }

  const value = options.trim === false ? rawValue : rawValue.trim();

  if (!options.allowEmpty && value.length === 0) {
    return options.fallback;
  }

  return value;
}

export function readRequiredStringEnv(env: NodeJS.ProcessEnv, name: string): string {
  const value = readStringEnv(env, name);

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
}

export function readBooleanEnv(
  env: NodeJS.ProcessEnv,
  name: string,
  options: ReadBooleanEnvOptions = {},
): boolean {
  const rawValue = readStringEnv(env, name, { trim: true });

  if (rawValue === undefined) {
    return options.fallback ?? false;
  }

  const normalizedValue = rawValue.toLowerCase();

  if (['true', '1', 'yes', 'y', 'on'].includes(normalizedValue)) {
    return true;
  }

  if (['false', '0', 'no', 'n', 'off'].includes(normalizedValue)) {
    return false;
  }

  return options.fallback ?? false;
}

export function readNumberEnv(
  env: NodeJS.ProcessEnv,
  name: string,
  options: ReadNumberEnvOptions = {},
): number {
  const rawValue = readStringEnv(env, name, { trim: true });

  if (rawValue === undefined) {
    return options.fallback ?? 0;
  }

  const parsedValue = Number(rawValue);

  if (!Number.isFinite(parsedValue)) {
    return options.fallback ?? 0;
  }

  if (options.min !== undefined && parsedValue < options.min) {
    return options.fallback ?? options.min;
  }

  if (options.max !== undefined && parsedValue > options.max) {
    return options.fallback ?? options.max;
  }

  return parsedValue;
}
