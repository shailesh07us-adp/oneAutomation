export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

export function maskValue(value: string, visibleCharacterCount = 4): string {
  if (value.length <= visibleCharacterCount) {
    return '*'.repeat(value.length);
  }

  const visibleSuffix = value.slice(-visibleCharacterCount);
  return `${'*'.repeat(value.length - visibleCharacterCount)}${visibleSuffix}`;
}
