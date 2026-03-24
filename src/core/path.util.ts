import path from 'node:path';

export function toPosixPath(value: string): string {
  return value.replace(/\\/g, '/');
}

export function toProjectRelativePath(filePath: string): string {
  return toPosixPath(path.relative(process.cwd(), filePath));
}
