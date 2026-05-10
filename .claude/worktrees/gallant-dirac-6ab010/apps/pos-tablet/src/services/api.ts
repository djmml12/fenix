/* Identical contract to pos-desktop — same backend, same auth headers */

/**
 * API base URL — resolves dynamically so tablets on the local network
 * always reach the backend on the same host that served the frontend.
 *
 * Priority:
 *   1. VITE_API_URL env var (set in .env for production builds)
 *   2. Same-origin for every web deployment (`/api`)
 *      - nginx proxies `/api` in production
 *      - Vite proxies `/api` in development
 *   3. Same hostname as the page, port 3000 only for Electron `file://`
 */
const configuredApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

// In Electron (file://) hostname is empty — fall back to 127.0.0.1.
// In browsers we use same-origin and let the web server proxy `/api`.
const _hostname = window.location.hostname || "127.0.0.1";
const isFileProtocol = window.location.protocol === "file:";

const API_BASE = configuredApiUrl
  ? configuredApiUrl.replace(/\/+$/, "")
  : isFileProtocol
    ? `http://${_hostname}:3000`
    : "";

export const apiRequest = async (endpoint: string, options: RequestInit & { timeoutMs?: number } = {}) => {
  const token      = localStorage.getItem("token");
  const controller = new AbortController();
  const timeoutMs  = options.timeoutMs ?? 30_000;
  const timeoutId  = window.setTimeout(() => controller.abort(), timeoutMs);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> ?? {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE}/api${endpoint}`, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });

    const contentType = response.headers.get("content-type") ?? "";
    const data = contentType.includes("application/json")
      ? await response.json()
      : null;

    if (!response.ok) {
      if (response.status === 401) {
        localStorage.removeItem("token");
      }
      throw new Error((data as { message?: string })?.message ?? "API error");
    }

    return data as unknown;
  } catch (err: unknown) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Tiempo de espera agotado con el backend");
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
};
