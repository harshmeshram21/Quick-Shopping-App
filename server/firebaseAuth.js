import { createVerify } from "node:crypto";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const CLOCK_SKEW_SECONDS = 300;
const DEFAULT_CERTS_TTL_MS = 60 * 60 * 1000;

function decodeBase64UrlJson(segment) {
  const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padding = (4 - (normalized.length % 4)) % 4;
  const json = Buffer.from(normalized + "=".repeat(padding), "base64").toString(
    "utf8"
  );
  return JSON.parse(json);
}

function parseMaxAgeMs(cacheControlHeader) {
  if (!cacheControlHeader) return DEFAULT_CERTS_TTL_MS;
  const match = /max-age=(\d+)/i.exec(cacheControlHeader);
  if (!match) return DEFAULT_CERTS_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  return Number.isFinite(seconds) && seconds > 0
    ? seconds * 1000
    : DEFAULT_CERTS_TTL_MS;
}

/**
 * Create a Firebase ID token verifier using Google's rotating public X.509 certificates.
 */
export function createFirebaseTokenVerifier({
  projectId,
  fetchImpl = globalThis.fetch,
}) {
  let certCache = { expiresAt: 0, certs: {} };
  let pendingFetch = null;

  async function getPublicCerts() {
    if (certCache.expiresAt > Date.now() && Object.keys(certCache.certs).length) {
      return certCache.certs;
    }

    if (!pendingFetch) {
      pendingFetch = (async () => {
        const response = await fetchImpl(GOOGLE_CERTS_URL, {
          signal: AbortSignal.timeout(10_000),
        });
        if (!response.ok) {
          throw Object.assign(
            new Error("Unable to verify authentication credentials."),
            { statusCode: 503 }
          );
        }
        const certs = await response.json();
        const maxAgeMs = parseMaxAgeMs(response.headers?.get?.("cache-control"));
        certCache = {
          certs: certs && typeof certs === "object" ? certs : {},
          expiresAt: Date.now() + maxAgeMs,
        };
        return certCache.certs;
      })().finally(() => {
        pendingFetch = null;
      });
    }

    return pendingFetch;
  }

  return async function verifyIdToken(token) {
    if (!token || typeof token !== "string") {
      throw Object.assign(new Error("Authentication required."), {
        statusCode: 401,
      });
    }

    const parts = token.split(".");
    if (parts.length !== 3) {
      throw Object.assign(new Error("Invalid authentication token."), {
        statusCode: 401,
      });
    }

    let header;
    let payload;
    try {
      header = decodeBase64UrlJson(parts[0]);
      payload = decodeBase64UrlJson(parts[1]);
    } catch {
      throw Object.assign(new Error("Invalid authentication token."), {
        statusCode: 401,
      });
    }

    if (header?.alg !== "RS256" || typeof header?.kid !== "string") {
      throw Object.assign(new Error("Invalid authentication token."), {
        statusCode: 401,
      });
    }

    const certs = await getPublicCerts();
    const certificate = certs[header.kid];
    if (!certificate) {
      throw Object.assign(new Error("Invalid authentication token."), {
        statusCode: 401,
      });
    }

    const signatureValid = createVerify("RSA-SHA256")
      .update(`${parts[0]}.${parts[1]}`)
      .end()
      .verify(certificate, Buffer.from(parts[2], "base64url"));

    if (!signatureValid) {
      throw Object.assign(new Error("Invalid authentication token."), {
        statusCode: 401,
      });
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    const expectedIssuer = `https://securetoken.google.com/${projectId}`;
    if (
      payload?.aud !== projectId ||
      payload?.iss !== expectedIssuer ||
      typeof payload?.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload?.exp !== "number" ||
      payload.exp <= nowSeconds ||
      typeof payload?.iat !== "number" ||
      payload.iat > nowSeconds + CLOCK_SKEW_SECONDS ||
      (typeof payload?.auth_time === "number" &&
        payload.auth_time > nowSeconds + CLOCK_SKEW_SECONDS)
    ) {
      throw Object.assign(new Error("Authentication session has expired."), {
        statusCode: 401,
      });
    }

    return {
      uid: payload.sub,
      email: typeof payload.email === "string" ? payload.email : null,
    };
  };
}
