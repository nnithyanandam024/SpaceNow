import { apiRequest } from './apiClient';

export const adminService = {
  async getDashboardSummary() {
    try {
      const data = await apiRequest('/api/admin/dashboard');
      return { success: true, data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async getAuditLogs() {
    try {
      const data = await apiRequest('/api/admin/logs');
      return { success: true, data: data || [] };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async getStaffList() {
    try {
      const data = await apiRequest('/api/admin/staff');
      return { success: true, data: data || [] };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async createStaff({ fullName, email, phone, password }) {
    try {
      const staff = await apiRequest('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone, password }),
      });
      return { success: true, staff };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async createVenue({ name, address, city, latitude, longitude, baseHourlyRate }) {
    try {
      const venue = await apiRequest('/api/admin/venues', {
        method: 'POST',
        body: JSON.stringify({ name, address, city, latitude, longitude, baseHourlyRate }),
      });
      return { success: true, data: venue };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async createResource({ venueId, code, resourceType, metadata = {} }) {
    try {
      const resource = await apiRequest('/api/admin/resources', {
        method: 'POST',
        body: JSON.stringify({ venueId, code, resourceType, metadata }),
      });
      return { success: true, data: resource };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async updateResourceStatus(resourceId, status) {
    try {
      const resource = await apiRequest(`/api/admin/resources/${resourceId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return { success: true, data: resource };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },

  async deleteResource(resourceId) {
    try {
      await apiRequest(`/api/admin/resources/${resourceId}`, { method: 'DELETE' });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  },
};
