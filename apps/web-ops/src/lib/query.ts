// Query strings for the S3 report reads: arrays go out as `status=a,b` (openapi `style: form,
// explode: false`). Axios would send `status[]=a`, which the API rejects as a malformed bracket key.
export function commaQuery(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, Array.isArray(value) ? value.join(',') : String(value));
  }
  return search.toString();
}

export const commaParams = { paramsSerializer: { serialize: commaQuery } } as const;
