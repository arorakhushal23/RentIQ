import axiosInstance from '../api/axiosInstance';

/**
 * Resolve the backend origin (protocol + host + port) from axios configuration
 * or VITE_API_URL, supporting both local dev (5173 -> 5000) and reverse-proxied deployments.
 */
export function getBackendOrigin() {
    const rawBase =
        axiosInstance?.defaults?.baseURL ||
        import.meta?.env?.VITE_API_URL ||
        'http://localhost:5000/api';

    const trimmed = String(rawBase).trim().replace(/\/+$/, '');
    const withoutApi = trimmed.endsWith('/api') ? trimmed.slice(0, -4) : trimmed;

    if (!withoutApi) {
        return typeof window !== 'undefined' ? window.location.origin : '';
    }

    if (/^https?:\/\//i.test(withoutApi)) {
        return withoutApi.replace(/\/+$/, '');
    }

    if (typeof window !== 'undefined') {
        const prefix = withoutApi.startsWith('/') ? withoutApi : `/${withoutApi}`;
        return `${window.location.origin}${prefix}`.replace(/\/+$/, '');
    }

    return withoutApi;
}

/**
 * Convert a relative API/upload path (e.g., `/api/inspections/photo/52`) or
 * already-qualified URL into a valid backend URL.
 */
export function resolveBackendUrl(pathOrUrl) {
    if (!pathOrUrl) return '';
    const value = String(pathOrUrl).trim();
    if (/^(https?:|blob:|data:)/i.test(value)) {
        return value;
    }
    const normalizedPath = value.startsWith('/') ? value : `/${value}`;
    const origin = getBackendOrigin();
    return origin ? `${origin}${normalizedPath}` : normalizedPath;
}

/**
 * Convert an API endpoint path (e.g., `/api/inspections/photo/52` or `/inspections/photo/52`)
 * into a path safe for `axiosInstance` whose `baseURL` already ends with `/api`, avoiding `/api/api/`.
 */
export function toAxiosRequestPath(pathOrUrl) {
    if (!pathOrUrl) return '';
    const value = String(pathOrUrl).trim();
    if (/^(https?:|blob:|data:)/i.test(value)) {
        return value;
    }
    const normalizedPath = value.startsWith('/') ? value : `/${value}`;
    const rawBase =
        axiosInstance?.defaults?.baseURL ||
        import.meta?.env?.VITE_API_URL ||
        'http://localhost:5000/api';
    const baseTrimmed = String(rawBase).trim().replace(/\/+$/, '');

    if (baseTrimmed.endsWith('/api')) {
        if (normalizedPath === '/api') return '/';
        if (normalizedPath.startsWith('/api/')) {
            return normalizedPath.slice(4);
        }
    }
    return normalizedPath;
}
