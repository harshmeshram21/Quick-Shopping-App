import { getDefaultApp } from "../server/app.js";

/**
 * Normalize Vercel rewrite query params into the original /api/* path before
 * dispatching to the shared Express application.
 */
export function normalizeVercelApiRequest(request) {
  const parsed = new URL(request.url || "/", "http://localhost");
  const matchedSegments = parsed.searchParams.getAll("__vercel_path");
  parsed.searchParams.delete("__vercel_path");

  if (
    matchedSegments.length > 0 &&
    (parsed.pathname === "/api/index" || parsed.pathname === "/api")
  ) {
    const cleanPath = matchedSegments
      .join("/")
      .replace(/^\/+/, "");
    const query = parsed.searchParams.toString();
    request.url = `/api/${cleanPath}${query ? `?${query}` : ""}`;
    return;
  }

  const query = parsed.searchParams.toString();
  request.url = `${parsed.pathname}${query ? `?${query}` : ""}`;
}

export default function handler(request, response) {
  normalizeVercelApiRequest(request);
  return getDefaultApp()(request, response);
}
