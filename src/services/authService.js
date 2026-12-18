import { apiRequest, clearAuthSession, getAuthSession, setAuthSession } from './apiClient';

export const authService = {
  async signUp({ email, password, fullName, phone }) {
    try {
      const res = await apiRequest('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName?.trim(),
          email: email?.trim().toLowerCase(),
          phone: phone?.trim() || null,
          password,
        }),
      });

      const session = {
        token: res.token,
        user: {
          id: res.user.id,
          name: res.user.fullName,
          email: res.user.email,
          phone: res.user.phone,
          role: res.user.role,
        },
      };
      await setAuthSession(session);
      return { success: true, user: session.user, token: res.token };
    } catch (error) {
      console.error('SignUp Error:', error);
      return { success: false, error: error.message };
    }
  },

  async signIn({ email, password }) {
    try {
      const normalizedEmail = String(email || '').trim().toLowerCase();
      if (!normalizedEmail || !password) {
        throw new Error('Email and password are required.');
      }

      const res = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: normalizedEmail,
          password,
        }),
      });

      const session = {
        token: res.token,
        user: {
          id: res.user.id,
          name: res.user.fullName,
          email: res.user.email,
          phone: res.user.phone,
          role: res.user.role,
        },
      };
      await setAuthSession(session);
      return { success: true, user: session.user, token: res.token };
    } catch (error) {
      console.error('SignIn Error:', error);
      return { success: false, error: error.message };
    }
  },

  async signOut() {
    await clearAuthSession();
  },

  async getSession() {
    return getAuthSession();
  },
};
