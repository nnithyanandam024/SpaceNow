import { apiRequest } from './apiClient';

export const bookingService = {
  async holdResource({ resourceId, startTime, endTime }) {
    try {
      const hold = await apiRequest('/api/bookings/hold', {
        method: 'POST',
        body: JSON.stringify({ resourceId, startTime, endTime }),
      });
      return { success: true, hold };
    } catch (error) {
      console.error('holdResource Error:', error);
      return { success: false, error: error.message, status: error.status };
    }
  },

  async confirmBooking({
    resourceId,
    startTime,
    endTime,
    holdToken,
    vehicleNumber,
    paymentMethod,
    idempotencyKey,
  }) {
    try {
      const booking = await apiRequest('/api/bookings/confirm', {
        method: 'POST',
        headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
        body: JSON.stringify({
          resourceId,
          startTime,
          endTime,
          holdToken: holdToken || null,
          vehicleNumber: vehicleNumber || null,
          paymentMethod: paymentMethod || 'UPI',
        }),
      });
      return { success: true, booking };
    } catch (error) {
      console.error('confirmBooking Error:', error);
      return { success: false, error: error.message, status: error.status };
    }
  },

  async getMyBookings() {
    try {
      const data = await apiRequest('/api/bookings/me');
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('getMyBookings Error:', error);
      return { success: false, error: error.message };
    }
  },

  async cancelBooking(bookingId) {
    try {
      const booking = await apiRequest(`/api/bookings/${bookingId}/cancel`, {
        method: 'POST',
      });
      return { success: true, booking };
    } catch (error) {
      console.error('cancelBooking Error:', error);
      return { success: false, error: error.message };
    }
  },
};
