const cache = new Map()
const IN_FLIGHT = new Map()

let fetchImplPromise = null

async function getFetch() {
  if (typeof globalThis.fetch === 'function') {
    return globalThis.fetch.bind(globalThis)
  }
  if (!fetchImplPromise) {
    fetchImplPromise = import('node-fetch').then((mod) => mod.default || mod)
  }
  return fetchImplPromise
}

function getCacheKey(query) {
  return query.trim().toLowerCase()
}

async function geocodeLocation(rawAddress) {
  const address = String(rawAddress || '').trim()
  if (!address) return null

  const cacheKey = getCacheKey(address)
  if (cache.has(cacheKey)) {
    return cache.get(cacheKey)
  }

  if (IN_FLIGHT.has(cacheKey)) {
    return IN_FLIGHT.get(cacheKey)
  }

  const GOOGLE_API_KEY = process.env.GOOGLE_MAPS_API_KEY || 'AIzaSyDZNfkAjI9XMbzHrBdBw-1-Fv3QBzJ1uAE'

  if (!GOOGLE_API_KEY) {
    return null
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  const promise = (async () => {
    try {
      const params = new URLSearchParams({ address, key: GOOGLE_API_KEY })
      const url = `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
      const fetch = await getFetch()
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) {
        throw new Error(`Geocode request failed with status ${response.status}`)
      }
      const data = await response.json()
      if (data.status !== 'OK' || !Array.isArray(data.results) || !data.results.length) {
        throw new Error(`Geocode request unsuccessful: ${data.status || 'UNKNOWN'}`)
      }

  const best = data.results[0]
  const location = best.geometry?.location
  const formattedAddress = best.formatted_address || address
      if (!location || typeof location.lat !== 'number' || typeof location.lng !== 'number') {
        throw new Error('Geocode response missing coordinates')
      }

      const result = {
        lat: location.lat,
        lon: location.lng,
        formattedAddress,
        placeId: best.place_id || null,
      }
      cache.set(cacheKey, result)
      return result
    } finally {
      clearTimeout(timeout)
      IN_FLIGHT.delete(cacheKey)
    }
  })()

  IN_FLIGHT.set(cacheKey, promise)
  return promise
}

module.exports = {
  geocodeLocation,
}

async function reverseGeocode(lat, lon) {
  const latitude = Number(lat)
  const longitude = Number(lon)
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null
  const GOOGLE_API_KEY = process.env.GOOGLE_MAPS_API_KEY || 'AIzaSyDZNfkAjI9XMbzHrBdBw-1-Fv3QBzJ1uAE'
  if (!GOOGLE_API_KEY) return null

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)
  try {
    const params = new URLSearchParams({ latlng: `${latitude},${longitude}`, key: GOOGLE_API_KEY })
    const url = `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
    const fetch = await getFetch()
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Reverse geocode failed ${response.status}`)
    const data = await response.json()
    if (data.status !== 'OK' || !Array.isArray(data.results) || !data.results.length) return null
    const best = data.results[0]
    const formattedAddress = best.formatted_address || null
    // Extract city/administrative area level 1/2 from address components
    const components = best.address_components || []
    const find = (types) => {
      const c = components.find((comp) => types.every((t) => comp.types.includes(t)))
      return c ? c.long_name : null
    }
    const city = find(['locality']) || find(['administrative_area_level_2']) || find(['sublocality']) || null
    const state = find(['administrative_area_level_1']) || null
    return { lat: latitude, lon: longitude, formattedAddress, city, state }
  } finally {
    clearTimeout(timeout)
  }
}

module.exports = { geocodeLocation, reverseGeocode }
