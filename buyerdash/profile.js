// Buyer Profile Page Script

const API_BASE_URL = resolveApiBase()

function resolveApiBase() {
  const override = window.__API_BASE_URL__ || window.API_BASE_URL || localStorage.getItem('API_BASE_URL')
  if (typeof override === 'string' && override.trim()) {
    return override.trim()
  }
  const { protocol, hostname, port } = window.location
  if (protocol === 'file:' || !hostname) {
    return 'http://localhost:3000'
  }
  const normalizedProtocol = protocol === 'https:' ? 'https:' : 'http:'
  const normalizedHost = hostname || 'localhost'
  const isLocalHost = ['localhost', '127.0.0.1'].includes(normalizedHost)
  if (isLocalHost && port && port !== '3000') {
    return `${normalizedProtocol}//${normalizedHost}:3000`
  }
  if (isLocalHost && !port) {
    return `${normalizedProtocol}//${normalizedHost}:3000`
  }
  return `${normalizedProtocol}//${normalizedHost}${port ? `:${port}` : ''}`
}

function apiFetch(path, options = {}) {
  const target = path.startsWith('http') ? path : `${API_BASE_URL}${path}`
  return fetch(target, options)
}

// Simple notification helper
function showNotification(message, type = 'success') {
  const el = document.createElement('div')
  el.textContent = message
  el.style.cssText = `position:fixed;top:20px;right:20px;padding:12px 16px;border-radius:8px;color:#fff;z-index:1000;` +
    (type === 'success' ? 'background:#22c55e' : type === 'error' ? 'background:#ef4444' : 'background:#3b82f6')
  document.body.appendChild(el)
  setTimeout(() => { el.remove() }, 2500)
}

// API helpers with auth token
async function apiGet(url) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!resp.ok) throw new Error(`GET ${url} failed`)
  return resp.json()
}

async function apiPut(url, body) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  if (!resp.ok) throw new Error(`PUT ${url} failed`)
  return resp.json()
}

// Load settings into form
async function loadSettings() {
  try {
    const s = await apiGet('/api/settings')
    const profile = s.profile || {}
    document.getElementById('buyer-email').value = profile.email || ''
    document.getElementById('buyer-phone').value = profile.phone || ''
    document.getElementById('buyer-location').value = profile.location || ''
  } catch (e) {
    // no-op
  }
}

// Save profile data (email, phone, location)
async function saveProfile() {
  const email = document.getElementById('buyer-email').value.trim()
  const phone = document.getElementById('buyer-phone').value.trim()
  const location = document.getElementById('buyer-location').value.trim()
  try {
    await apiPut('/api/settings', { profile: { email, phone, location } })
    showNotification('Profile updated successfully', 'success')
  } catch (e) {
    showNotification('Failed to update profile', 'error')
  }
}

// Autofill location using browser geolocation
function autofillLocation() {
  try {
    if (!('geolocation' in navigator)) {
      showNotification('Geolocation not supported', 'error')
      return
    }
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords
      (async () => {
        try {
          // Attempt to reverse geocode via backend
          const token = localStorage.getItem('authToken')
          const url = `/api/geocode/reverse?lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`
          const resp = await apiFetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
          const input = document.getElementById('buyer-location')
          if (resp.ok) {
            const data = await resp.json().catch(() => null)
            if (data) {
              const city = data.city || ''
              const state = data.state || ''
              if (city || state) {
                input.value = [city, state].filter(Boolean).join(', ')
                showNotification('Location detected and formatted. Review and Save to apply.', 'success')
                return
              }
              if (data.formattedAddress) {
                input.value = data.formattedAddress
                showNotification('Location detected. Review and Save to apply.', 'success')
                return
              }
            }
          }
          // Fallback to lat/lon display
          input.value = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
          showNotification('Location detected (lat/lon). Review and Save to apply.', 'success')
        } catch (err) {
          const input = document.getElementById('buyer-location')
          input.value = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
          showNotification('Location detected (lat/lon). Review and Save to apply.', 'success')
        }
      })()
    }, (err) => {
      showNotification('Unable to get location: ' + err.message, 'error')
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 })
  } catch (e) {
    showNotification('Failed to detect location', 'error')
  }
}

// Logout for buyer
function buyerLogout() {
  try {
    localStorage.removeItem('userLogin')
    localStorage.removeItem('userAccount')
    localStorage.removeItem('isLoggedIn')
    localStorage.removeItem('authToken')
    localStorage.removeItem('currentBuyer')
  } catch (e) {}
  window.location.replace('../Buyerlogin/buy.html')
}

// Init
document.addEventListener('DOMContentLoaded', loadSettings)
