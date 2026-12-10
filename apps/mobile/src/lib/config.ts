/**
 * Where the API runs. On a phone, localhost is the phone itself, so set
 * EXPO_PUBLIC_API_URL to your computer's LAN address, e.g.
 * http://192.168.1.20:4000.
 */
export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000';

/** Must match "scheme" in app.json and TRUSTED_ORIGINS on the API. */
export const APP_SCHEME = 'schoolapp';
