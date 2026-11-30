import axios from 'axios';

/**
 * Normalizes the API base URL to ensure it always ends with /api,
 * without creating duplicate slashes (e.g. //api) or duplicate segments (e.g. /api/api).
 *
 * Examples:
 *   "https://secur-evidence-vault.onrender.com"   -> "https://secur-evidence-vault.onrender.com/api"
 *   "https://secur-evidence-vault.onrender.com/"  -> "https://secur-evidence-vault.onrender.com/api"
 *   "https://secur-evidence-vault.onrender.com/api"  -> "https://secur-evidence-vault.onrender.com/api"
 *   "https://secur-evidence-vault.onrender.com/api/" -> "https://secur-evidence-vault.onrender.com/api"
 *   undefined / "" -> "/api"
 */
export function getApiBaseUrl(rawUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return '/api';
  }

  // Strip trailing slashes and whitespace
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }

  // If it already ends with /api, keep it clean
  if (trimmed.endsWith('/api')) {
    return trimmed;
  }

  // Otherwise append /api without creating double slashes
  return `${trimmed}/api`;
}

export const API_BASE_URL = getApiBaseUrl();

/**
 * Returns the backend root URL without trailing /api, ensuring relative resources
 * like /uploads/... or /api/... always resolve to the actual server instead of Vercel.
 */
export function getBackendBaseUrl(rawUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    // When deployed on Vercel and env is not provided, default to the Render backend origin
    if (typeof window !== 'undefined' && window.location.hostname.includes('vercel.app')) {
      return 'https://secur-evidence-vault.onrender.com';
    }
    return '';
  }

  let trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/api')) {
    trimmed = trimmed.slice(0, -4).replace(/\/+$/, '');
  }
  return trimmed;
}

export const BACKEND_BASE_URL = getBackendBaseUrl();

/**
 * Ensures any media URL (whether relative /uploads/..., /api/..., or full URL)
 * is resolved against the full backend base URL, never against the Vercel frontend domain.
 */
export function resolveMediaUrl(path) {
  if (!path) return '';
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('blob:') ||
    path.startsWith('data:')
  ) {
    return path;
  }

  const base = BACKEND_BASE_URL;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  if (!base) {
    return cleanPath;
  }
  return `${base}${cleanPath}`;
}

// API base client with automatic credentials (cookies) handling
const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true, // Send httpOnly cookies with requests
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach token from localStorage if available (dual-mode cookie + bearer)
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('evidence_vault_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Critical: When payload is FormData, remove manual Content-Type header so
    // Axios & the browser generate 'multipart/form-data; boundary=...' automatically
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor: handle session expiry gracefully
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear local storage if token expired
      localStorage.removeItem('evidence_vault_token');
      localStorage.removeItem('evidence_vault_user');
      
      // Only redirect if on a protected route (avoid disrupting login/signup pages)
      const isPublicPath =
        window.location.pathname === '/login' ||
        window.location.pathname === '/signup' ||
        window.location.pathname === '/unauthorized';

      if (!isPublicPath) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;

