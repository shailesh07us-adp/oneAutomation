function trimEdgeSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, '');
}

export function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

export function ensureTrailingSlash(url: string): string {
  return url.endsWith('/') ? url : `${url}/`;
}

export function normaliseBaseUrl(url: string): string {
  return trimTrailingSlash(url.trim());
}

export function joinUrlSegments(baseUrl: string, ...segments: string[]): string {
  const sanitizedSegments = segments
    .map((segment) => trimEdgeSlashes(segment))
    .filter((segment) => segment.length > 0);

  if (sanitizedSegments.length === 0) {
    return normaliseBaseUrl(baseUrl);
  }

  return `${normaliseBaseUrl(baseUrl)}/${sanitizedSegments.join('/')}`;
}
