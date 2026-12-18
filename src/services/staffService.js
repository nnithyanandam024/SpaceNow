import { apiRequest } from './apiClient';

export const staffService = {
  async verifyBookingQRCode(bookingCode, qrSignature = null) {
    try {
      const res = await apiRequest('/api/staff/verify-qr', {
        method: 'POST',
        body: JSON.stringify({
          bookingCode: String(bookingCode || '').trim(),
          qrSignature: qrSignature || null,
        }),
      });

      if (!res.valid) {
        return {
          success: false,
          error: res.message || 'Verification failed.',
          booking: res.booking || null,
        };
      }

      return {
        success: true,
        action: res.action,
        message: res.message,
        booking: res.booking,
      };
    } catch (error) {
      console.error('verifyBookingQRCode Error:', error);
      return { success: false, error: error.message };
    }
  },

  async createManualBooking({ resourceId, vehicleNumber, paymentMethod = 'CASH', durationHours = 2 }) {
    try {
      const booking = await apiRequest('/api/staff/manual-booking', {
        method: 'POST',
        body: JSON.stringify({
          resourceId,
          vehicleNumber,
          paymentMethod,
          durationHours,
        }),
      });
      return { success: true, booking };
    } catch (error) {
      console.error('createManualBooking Error:', error);
      return { success: false, error: error.message };
    }
  },

  async listRecentBookings() {
    try {
      const data = await apiRequest('/api/staff/bookings');
      return { success: true, data: data || [] };
    } catch (error) {
      console.error('listRecentBookings Error:', error);
      return { success: false, error: error.message };
    }
  },

  async checkInBooking(bookingId) {
    try {
      const data = await apiRequest(`/api/staff/bookings/${bookingId}/check-in`, {
        method: 'POST',
      });
      return { success: true, booking: data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async checkOutBooking(bookingId) {
    try {
      const data = await apiRequest(`/api/staff/bookings/${bookingId}/check-out`, {
        method: 'POST',
      });
      return { success: true, booking: data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },
};
