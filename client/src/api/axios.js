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

