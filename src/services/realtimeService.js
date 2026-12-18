/**
 * SpaceNow Live Refresh Service
 * Replaces Supabase Realtime channels with lightweight polling / event triggers
 * backed by Spring Boot REST endpoints.
 */
const listeners = new Set();

export const realtimeService = {
  notifyChange(topic = 'all') {
    listeners.forEach((cb) => {
      try {
        cb({ topic });
      } catch (err) {
        console.warn('[Realtime] listener error:', err);
      }
    });
  },

  subscribeToSlots(_locationId, callback) {
    if (typeof callback === 'function') {
      listeners.add(callback);
    }
    const timerId = setInterval(() => {
      if (typeof callback === 'function') {
        callback({ eventType: 'POLL' });
      }
    }, 15000);
    return { timerId, callback };
  },

  subscribeToBookings(callback) {
    if (typeof callback === 'function') {
      listeners.add(callback);
    }
    const timerId = setInterval(() => {
      if (typeof callback === 'function') {
        callback({ eventType: 'POLL' });
      }
    }, 15000);
    return { timerId, callback };
  },

  subscribeToVerificationLogs(callback) {
    return this.subscribeToBookings(callback);
  },

  subscribeToPayments(callback) {
    return this.subscribeToBookings(callback);
  },

  unsubscribe(handle) {
    if (!handle) return;
    if (handle.timerId) {
      clearInterval(handle.timerId);
    }
    if (handle.callback) {
      listeners.delete(handle.callback);
    }
  },
};
