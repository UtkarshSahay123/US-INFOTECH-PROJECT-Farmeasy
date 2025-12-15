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

function normalizeCoord(coords) {
  if (!coords) return null
  const lat = Number(coords.lat ?? coords.latitude)
  const lon = Number(coords.lon ?? coords.lng ?? coords.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  if (lat === 0 && lon === 0) return null
  return { lat, lon }
}

async function getTravelMetrics({ originCoords, destinationCoords, mode = 'driving' }) {
  const origin = normalizeCoord(originCoords)
  const destination = normalizeCoord(destinationCoords)
  if (!origin || !destination) return null

  const cacheKey = `${origin.lat},${origin.lon}|${destination.lat},${destination.lon}|${mode}`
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
      const params = new URLSearchParams({
        origins: `${origin.lat},${origin.lon}`,
        destinations: `${destination.lat},${destination.lon}`,
        mode,
        units: 'metric',
        key: GOOGLE_API_KEY,
      })
      const url = `https://maps.googleapis.com/maps/api/distancematrix/json?${params.toString()}`
      const fetch = await getFetch()
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) {
        throw new Error(`DistanceMatrix request failed with status ${response.status}`)
      }
      const data = await response.json()
      if (data.status !== 'OK') {
        throw new Error(`DistanceMatrix API status ${data.status || 'UNKNOWN'}`)
      }
      const element = data.rows?.[0]?.elements?.[0]
      if (!element || element.status !== 'OK') {
        return null
      }
      const distanceMeters = element.distance?.value
      const durationSeconds = element.duration?.value
      return {
        distanceKm: Number.isFinite(distanceMeters) ? distanceMeters / 1000 : null,
        durationMinutes: Number.isFinite(durationSeconds) ? durationSeconds / 60 : null,
        raw: element,
      }
    } catch (err) {
      console.warn('Distance matrix lookup failed', err?.message || err)
      return null
    } finally {
      clearTimeout(timeout)
      IN_FLIGHT.delete(cacheKey)
    }
  })()

  IN_FLIGHT.set(cacheKey, promise)
  const result = await promise
  if (result) {
    cache.set(cacheKey, result)
  }
  return result
}

module.exports = {
  getTravelMetrics,
  normalizeCoord,
}
