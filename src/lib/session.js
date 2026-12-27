// Remembers the derived key (never the password) for one day.
// Note: all project pages of one github.io account share this storage.
export const STORE_KEY = 'public-artifact.session';
export const SESSION_MS = 24 * 60 * 60 * 1000;

export function saveSession(key, salt, now = Date.now(), storage = localStorage) {
  const session = { key, salt, expires: now + SESSION_MS };
  storage.setItem(STORE_KEY, JSON.stringify(session));
  return session;
}

export function loadSession(salt, now = Date.now(), storage = localStorage) {
  try {
    const session = JSON.parse(storage.getItem(STORE_KEY));
    if (session?.salt === salt && typeof session.key === 'string'
      && session.expires > now && session.expires <= now + SESSION_MS) return session;
  } catch {
    // unreadable entry: treat as signed out
  }
  storage.removeItem(STORE_KEY);
  return null;
}

export const clearSession = (storage = localStorage) => storage.removeItem(STORE_KEY);
