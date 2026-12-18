import { apiRequest } from './apiClient';

export const parkingService = {
  /**
   * Fetch nearby venues from Spring Boot + PostGIS, optionally filtered by asset type
   * @param {{ lat?: number, lng?: number, radiusKm?: number, type?: 'PARKING'|'EV_CHARGER'|'DESK' }} params
   */
  async getParkingLocations(params = {}) {
    try {
      const qs = new URLSearchParams();
      if (params.lat != null && params.lng != null) {
        qs.append('lat', String(params.lat));
        qs.append('lng', String(params.lng));
      }
      if (params.radiusKm != null) {
        qs.append('radiusKm', String(params.radiusKm));
      }
      if (params.type && params.type !== 'ALL') {
        qs.append('type', params.type);
      }

      const queryStr = qs.toString();
      const venues = await apiRequest(`/api/venues/nearby${queryStr ? `?${queryStr}` : ''}`);

      const formatted = (venues || []).map((v) => {
        const rate = Number(v.baseHourlyRate || 30);
        const distKm = Number(v.distanceKm || 0);
        return {
          id: v.id,
          location_id: v.id,
          name: v.name,
          address: v.address || '',
          street: v.address || 'Sathyamangalam, TN',
          city: v.city || 'Sathyamangalam',
          latitude: v.latitude,
          longitude: v.longitude,
          lat: v.latitude,
          lng: v.longitude,
          rate,
          price: `₹${rate}/hr`,
          distanceKm: distKm,
          distance: `${distKm} km away`,
          time: `${Math.max(2, Math.round(distKm * 3 + 2))} mins`,
          availableSlots: Number(v.availableResources ?? 0),
          totalSlots: Number(v.totalResources ?? 0),
          total_capacity: Number(v.totalResources ?? 0),
          rating: 4.8,
        };
      });

      return { success: true, data: formatted };
    } catch (error) {
      console.error('getParkingLocations Error:', error);
      return { success: false, error: error.message };
    }
  },

  /**
   * Fetch time-window availability for a venue's resources (PARKING, EV_CHARGER, DESK)
   */
  async getResourcesForWindow(venueId, { startTime, endTime, type } = {}) {
    try {
      const qs = new URLSearchParams();
      if (startTime) qs.append('start', startTime);
      if (endTime) qs.append('end', endTime);
      if (type && type !== 'ALL') qs.append('type', type);

      const queryStr = qs.toString();
      const resources = await apiRequest(
        `/api/venues/${venueId}/resources${queryStr ? `?${queryStr}` : ''}`
      );
      return { success: true, data: resources || [] };
    } catch (error) {
      console.error('getResourcesForWindow Error:', error);
      return { success: false, error: error.message };
    }
  },
};
