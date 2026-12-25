/** Set VITE_API_URL to the deployed backend; the default is the local FastAPI server. A last "/" is removed. */
export const cleanUrl = (url) => (url || 'http://localhost:8000').replace(/\/+$/, '');

export const API_URL = cleanUrl(import.meta.env.VITE_API_URL);
