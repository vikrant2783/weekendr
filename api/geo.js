// Approximate visitor city from Vercel edge geo headers.
// Privacy: latitude/longitude headers are used only in-memory to pick the
// nearest supported wkndo origin city. They are never returned or stored.
var CITIES = [
  { code: 'miami', name: 'Miami', state: 'FL', lat: 25.7617, lng: -80.1918 },
  { code: 'nyc', name: 'New York', state: 'NY', lat: 40.7128, lng: -74.0060 },
  { code: 'la', name: 'Los Angeles', state: 'CA', lat: 34.0522, lng: -118.2437 },
  { code: 'chicago', name: 'Chicago', state: 'IL', lat: 41.8781, lng: -87.6298 },
  { code: 'houston', name: 'Houston', state: 'TX', lat: 29.7604, lng: -95.3698 },
  { code: 'phoenix', name: 'Phoenix', state: 'AZ', lat: 33.4484, lng: -112.0740 },
  { code: 'sandiego', name: 'San Diego', state: 'CA', lat: 32.7157, lng: -117.1611 },
  { code: 'dallas', name: 'Dallas', state: 'TX', lat: 32.7767, lng: -96.7970 },
  { code: 'seattle', name: 'Seattle', state: 'WA', lat: 47.6062, lng: -122.3321 },
  { code: 'boston', name: 'Boston', state: 'MA', lat: 42.3601, lng: -71.0589 },
  { code: 'denver', name: 'Denver', state: 'CO', lat: 39.7392, lng: -104.9903 },
  { code: 'atlanta', name: 'Atlanta', state: 'GA', lat: 33.7490, lng: -84.3880 },
  { code: 'lasvegas', name: 'Las Vegas', state: 'NV', lat: 36.1699, lng: -115.1398 },
  { code: 'orlando', name: 'Orlando', state: 'FL', lat: 28.5383, lng: -81.3792 },
  { code: 'tampa', name: 'Tampa', state: 'FL', lat: 27.9506, lng: -82.4572 },
  { code: 'nashville', name: 'Nashville', state: 'TN', lat: 36.1627, lng: -86.7816 },
  { code: 'austin', name: 'Austin', state: 'TX', lat: 30.2672, lng: -97.7431 },
  { code: 'portland', name: 'Portland', state: 'OR', lat: 45.5152, lng: -122.6784 },
  { code: 'sf', name: 'San Francisco', state: 'CA', lat: 37.7749, lng: -122.4194 },
  { code: 'neworleans', name: 'New Orleans', state: 'LA', lat: 29.9511, lng: -90.0715 },
  { code: 'dc', name: 'Washington DC', state: 'DC', lat: 38.9072, lng: -77.0369 },
  { code: 'columbus', name: 'Columbus', state: 'OH', lat: 39.9612, lng: -82.9988 },
  { code: 'charlotte', name: 'Charlotte', state: 'NC', lat: 35.2271, lng: -80.8431 },
  { code: 'kansascity', name: 'Kansas City', state: 'MO', lat: 39.0997, lng: -94.5786 },
  { code: 'sacramento', name: 'Sacramento', state: 'CA', lat: 38.5816, lng: -121.4944 },
  { code: 'saltlakecity', name: 'Salt Lake City', state: 'UT', lat: 40.7608, lng: -111.8910 },
  { code: 'richmond', name: 'Richmond', state: 'VA', lat: 37.5407, lng: -77.4360 }
];

function haversineKm(lat1, lng1, lat2, lng2) {
  var R = 6371, dLat = (lat2 - lat1) * Math.PI / 180, dLng = (lng2 - lng1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

function nearestCity(lat, lng) {
  var best = null, bestKm = Infinity;
  for (var i = 0; i < CITIES.length; i++) {
    var km = haversineKm(lat, lng, CITIES[i].lat, CITIES[i].lng);
    if (km < bestKm) { bestKm = km; best = CITIES[i]; }
  }
  // Only auto-select when a supported origin is reasonably near (~250 mi).
  if (!best || bestKm > 400) return null;
  return { code: best.code, name: best.name, state: best.state };
}

module.exports = function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  var h = req.headers || {};
  var city = null;
  try { city = h['x-vercel-ip-city'] ? decodeURIComponent(h['x-vercel-ip-city']) : null; }
  catch (e) { city = h['x-vercel-ip-city'] || null; }
  var region = h['x-vercel-ip-country-region'] || null;
  var country = h['x-vercel-ip-country'] || null;
  var lat = parseFloat(h['x-vercel-ip-latitude']);
  var lng = parseFloat(h['x-vercel-ip-longitude']);
  var nearest = null;
  if (country === 'US' && isFinite(lat) && isFinite(lng)) nearest = nearestCity(lat, lng);
  // Exact supported-city name match also works if coordinates are absent.
  if (!nearest && country === 'US' && city) {
    for (var i = 0; i < CITIES.length; i++) {
      if (CITIES[i].name.toLowerCase() === String(city).toLowerCase() &&
          (!region || CITIES[i].state === region)) {
        nearest = { code: CITIES[i].code, name: CITIES[i].name, state: CITIES[i].state };
        break;
      }
    }
  }
  return res.status(200).json({ city: city, region: region, country: country, nearest: nearest });
};
module.exports.nearestCity = nearestCity;
