import { env } from './env.js';

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function buildDirectionsUrl(destLat?: number | null, destLng?: number | null, addressFallback?: string) {
  if (destLat != null && destLng != null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressFallback || 'hospital')}`;
}

export async function estimateRouteDistance(params: {
  originLat?: number;
  originLng?: number;
  destLat?: number;
  destLng?: number;
}): Promise<{ distanceKm: number; estimatedMinutes: number; source: 'google_maps' | 'haversine' | 'default' }> {
  const { originLat, originLng, destLat, destLng } = params;
  if (
    env.googleMapsApiKey &&
    originLat != null &&
    originLng != null &&
    destLat != null &&
    destLng != null
  ) {
    try {
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?origins=${originLat},${originLng}&destinations=${destLat},${destLng}&key=${encodeURIComponent(env.googleMapsApiKey)}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = (await res.json()) as {
          rows?: Array<{ elements?: Array<{ status?: string; distance?: { value: number }; duration?: { value: number } }> }>;
        };
        const el = json.rows?.[0]?.elements?.[0];
        if (el?.status === 'OK' && el.distance && el.duration) {
          return {
            distanceKm: Math.round((el.distance.value / 1000) * 10) / 10,
            estimatedMinutes: Math.max(5, Math.round(el.duration.value / 60)),
            source: 'google_maps',
          };
        }
      }
    } catch {
      // Fallback cleanly to Haversine
    }
  }

  if (originLat != null && originLng != null && destLat != null && destLng != null) {
    const straight = haversineKm(originLat, originLng, destLat, destLng);
    const roadKm = Math.max(1.2, Math.round(straight * 1.25 * 10) / 10);
    return {
      distanceKm: roadKm,
      estimatedMinutes: Math.max(6, Math.round((roadKm / 26) * 60)),
      source: 'haversine',
    };
  }

  return { distanceKm: 5.0, estimatedMinutes: 16, source: 'default' };
}
