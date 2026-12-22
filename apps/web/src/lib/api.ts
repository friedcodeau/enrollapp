import { ApiResponse } from '@enroll/shared';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export interface UserContext {
  id: string;
  email: string;
  role: string;
  phone?: string | null;
  organizationId: string | null;
  organization?: {
    id?: string;
    name?: string;
    address?: string | null;
    phone?: string | null;
    logoUrl?: string | null;
  } | null;
  profile: {
    firstName: string;
    lastName: string;
    avatarUrl?: string | null;
    spouseFirstName?: string | null;
    spouseLastName?: string | null;
    spousePhone?: string | null;
    spouseEmail?: string | null;
    emergencyContacts?: unknown;
  } | null;
}

export function getTokens() {
  if (typeof window === 'undefined') return { accessToken: null, refreshToken: null };
  return {
    accessToken: localStorage.getItem('access_token'),
    refreshToken: localStorage.getItem('refresh_token'),
  };
}

export function setTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem('access_token', accessToken);
  localStorage.setItem('refresh_token', refreshToken);
}

export function clearTokens() {
  localStorage.removeItem('access_token');
  localStorage.removeItem('refresh_token');
  localStorage.removeItem('user_context');
}

export function getUserContext(): UserContext | null {
  if (typeof window === 'undefined') return null;
  const ctx = localStorage.getItem('user_context');
  if (!ctx) return null;
  try {
    return JSON.parse(ctx);
  } catch {
    return null;
  }
}

export function setUserContext(user: UserContext) {
  localStorage.setItem('user_context', JSON.stringify(user));
}

let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

async function handleTokenRotation(): Promise<string | null> {
  const { refreshToken } = getTokens();
  if (!refreshToken) return null;

  try {
    const res = await fetch('http://localhost:4000/api/v1/auth/token/refresh', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });

    if (!res.ok) {
      clearTokens();
      return null;
    }

    const json = await res.json() as ApiResponse<{ accessToken: string; refreshToken: string }>;
    if (json.success && json.data) {
      setTokens(json.data.accessToken, json.data.refreshToken);
      return json.data.accessToken;
    }
  } catch {
    // network error
  }
  clearTokens();
  return null;
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_BASE_URL}${path}`;
  const { accessToken } = getTokens();

  const headers = new Headers(options.headers);
  if (accessToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const reqOptions: RequestInit = {
    ...options,
    headers,
  };

  try {
    let response = await fetch(url, reqOptions);

    if (response.status === 401 && !path.includes('/auth/login') && !path.includes('/auth/token/refresh')) {
      // Access token expired, attempt refresh
      if (!isRefreshing) {
        isRefreshing = true;
        const newAccessToken = await handleTokenRotation();
        isRefreshing = false;
        
        if (newAccessToken) {
          onRefreshed(newAccessToken);
        } else {
          clearTokens();
          window.location.href = '/login';
          throw new Error('Unauthorized');
        }
      }

      // Wait for refresh to complete if multiple requests call concurrently
      const retryToken = await new Promise<string>((resolve, reject) => {
        subscribeTokenRefresh((token) => {
          if (token) {
            resolve(token);
          } else {
            reject(new Error('Refresh failed'));
          }
        });
      });

      headers.set('Authorization', `Bearer ${retryToken}`);
      response = await fetch(url, { ...options, headers });
    }

    if (!response.ok) {
      const errorJson = await response.json().catch(() => ({}));
      return {
        success: false,
        error: errorJson.error || { code: 'HTTP_ERROR', message: `HTTP Error ${response.status}` },
      };
    }

    return await response.json();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Network request failed';
    return {
      success: false,
      error: { code: 'NETWORK_ERROR', message },
    };
  }
}

export const api = {
  get: <T = unknown>(path: string, options?: RequestInit) => apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T = unknown>(path: string, body: unknown, options?: RequestInit) => apiRequest<T>(path, { ...options, method: 'POST', body: JSON.stringify(body) }),
  put: <T = unknown>(path: string, body: unknown, options?: RequestInit) => apiRequest<T>(path, { ...options, method: 'PUT', body: JSON.stringify(body) }),
  delete: <T = unknown>(path: string, options?: RequestInit) => apiRequest<T>(path, { ...options, method: 'DELETE' }),
};
