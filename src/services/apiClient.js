import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL } from '../config/api';

const SESSION_KEY = '@spacenow_auth_session';

let inMemorySession = null;

export async function setAuthSession(session) {
  inMemorySession = session;
  if (session) {
    await AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } else {
    await AsyncStorage.removeItem(SESSION_KEY);
  }
}

export async function getAuthSession() {
  if (inMemorySession) {
    return inMemorySession;
  }
  try {
    const raw = await AsyncStorage.getItem(SESSION_KEY);
    if (raw) {
      inMemorySession = JSON.parse(raw);
      return inMemorySession;
    }
  } catch (err) {
    console.warn('getAuthSession error:', err);
  }
  return null;
}

export async function clearAuthSession() {
  inMemorySession = null;
  try {
    await AsyncStorage.removeItem(SESSION_KEY);
  } catch (err) {
    console.warn('clearAuthSession error:', err);
  }
}

export async function apiRequest(path, options = {}) {
  const session = await getAuthSession();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (session?.token && !headers.Authorization) {
    headers.Authorization = `Bearer ${session.token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    const message = data?.message || data?.error || `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}
