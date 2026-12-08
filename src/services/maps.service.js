const env = require('../config/env');
const logger = require('../config/logger');

const EARTH_RADIUS_KM = 6371;

const toRad = (deg) => (deg * Math.PI) / 180;

const haversineDistanceKm = (origin, destination) => {
  const [lng1, lat1] = origin;
  const [lng2, lat2] = destination;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
};

/**
 * Calculates road distance (km) and ETA (minutes) between [lng, lat] coordinates.
 * Uses Google Maps Distance Matrix API when GOOGLE_MAPS_API_KEY is configured,
 * with automatic Haversine fallback.
 */
const calculateRouteMetrics = async (originCoords, destCoords) => {
  const [oLng, oLat] = originCoords;
  const [dLng, dLat] = destCoords;

  if (env.googleMapsApiKey && typeof fetch === 'function') {
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/distancematrix/json');
      url.searchParams.set('origins', `${oLat},${oLng}`);
      url.searchParams.set('destinations', `${dLat},${dLng}`);
      url.searchParams.set('mode', 'driving');
      url.searchParams.set('key', env.googleMapsApiKey);

      const response = await fetch(url.toString());
      const json = await response.json();
      const element = json?.rows?.[0]?.elements?.[0];

      if (json.status === 'OK' && element?.status === 'OK') {
        const distanceKm = Number((element.distance.value / 1000).toFixed(2));
        const durationMin = Math.max(1, Math.ceil(element.duration.value / 60));
        return {
          distanceKm,
          durationMin,
          provider: 'google_maps',
        };
      }
    } catch (err) {
      logger.warn('Google Maps Distance Matrix failed; using Haversine fallback', {
        error: err.message,
      });
    }
  }

  // Road distance is typically ~1.25x straight-line distance in urban areas
  const straightKm = haversineDistanceKm(originCoords, destCoords);
  const roadDistanceKm = Number((straightKm * 1.25).toFixed(2));
  const avgSpeedKmh = 35;
  const durationMin = Math.max(2, Math.ceil((roadDistanceKm / avgSpeedKmh) * 60));

  return {
    distanceKm: roadDistanceKm,
    durationMin,
    provider: 'haversine_fallback',
  };
};

module.exports = {
  haversineDistanceKm,
  calculateRouteMetrics,
};
