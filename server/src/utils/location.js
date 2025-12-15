const { stringSimilarity } = require('./similarity')

// Minimal lookup table for common Indian cities to derive approximate coordinates when
// users do not provide explicit latitude/longitude. Extend as needed.
const PRESET_COORDS = {
  delhi: { lat: 28.6139, lon: 77.209 },
  'new delhi': { lat: 28.6139, lon: 77.209 },
  mumbai: { lat: 19.076, lon: 72.8777 },
  bangalore: { lat: 12.9716, lon: 77.5946 },
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  chennai: { lat: 13.0827, lon: 80.2707 },
  kolkata: { lat: 22.5726, lon: 88.3639 },
  hyderabad: { lat: 17.385, lon: 78.4867 },
  pune: { lat: 18.5204, lon: 73.8567 },
  jaipur: { lat: 26.9124, lon: 75.7873 },
  ahmedabad: { lat: 23.0225, lon: 72.5714 },
  lucknow: { lat: 26.8467, lon: 80.9462 },
  surat: { lat: 21.1702, lon: 72.8311 },
  nagpur: { lat: 21.1458, lon: 79.0882 },
  chandigarh: { lat: 30.7333, lon: 76.7794 },
  kochi: { lat: 9.9312, lon: 76.2673 },
}

function normalize(str) {
  return String(str || '').trim().toLowerCase()
}

function parseCoordinates(str) {
  if (!str) return null
  const match = String(str).trim().match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/)
  if (!match) return null
  const lat = Number(match[1])
  const lon = Number(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

function lookupPreset(location) {
  const normalized = normalize(location)
  if (!normalized) return null
  if (PRESET_COORDS[normalized]) return PRESET_COORDS[normalized]
  // Try fuzzy match on known keys if user provided multi-word location
  for (const key of Object.keys(PRESET_COORDS)) {
    if (normalized.includes(key)) return PRESET_COORDS[key]
  }
  return null
}

function toCoordinates(location) {
  return parseCoordinates(location) || lookupPreset(location)
}

function degreesToRadians(value) {
  return (value * Math.PI) / 180
}

function haversineDistanceKm(coordA, coordB) {
  if (!coordA || !coordB) return null
  const earthRadiusKm = 6371
  const dLat = degreesToRadians(coordB.lat - coordA.lat)
  const dLon = degreesToRadians(coordB.lon - coordA.lon)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(degreesToRadians(coordA.lat)) *
      Math.cos(degreesToRadians(coordB.lat)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return earthRadiusKm * c
}

function isValidCoordinate(coord) {
  return coord && typeof coord.lat === 'number' && typeof coord.lon === 'number'
}

function locationMatch(locationA, locationB, options = {}) {
  const providedA = isValidCoordinate(options.coordA) ? options.coordA : null
  const providedB = isValidCoordinate(options.coordB) ? options.coordB : null

  const coordA = providedA || toCoordinates(locationA)
  const coordB = providedB || toCoordinates(locationB)
  let distanceKm = null
  let score = 0

  if (coordA && coordB) {
    distanceKm = haversineDistanceKm(coordA, coordB)
    if (distanceKm === null) {
      score = 0
    } else {
      score = 1 / (1 + distanceKm / 50) // decay over ~50km radius
    }
  } else {
    const a = normalize(locationA)
    const b = normalize(locationB)
    if (a && b) {
      score = stringSimilarity(a, b)
      if (a === b) score = 1
      else if (a.split(',')[0] === b.split(',')[0]) score = Math.max(score, 0.7)
    }
  }

  return {
    score,
    distanceKm,
    coordA,
    coordB,
  }
}

module.exports = {
  toCoordinates,
  haversineDistanceKm,
  locationMatch,
}
