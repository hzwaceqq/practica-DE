const USER_KEY = "stepmarket_current_user";

export function loadUser() {
  try { const raw = localStorage.getItem(USER_KEY); return raw ? JSON.parse(raw) : null; }
  catch { return null; }
}

export function saveUser(user) { localStorage.setItem(USER_KEY, JSON.stringify(user)); }
export function clearUser() { localStorage.removeItem(USER_KEY); }
