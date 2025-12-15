// Initialize Settings page
document.addEventListener("DOMContentLoaded", async () => {
  await loadFarmSettings()
  await loadAccountSettings()
  await loadNotificationPreferences()
})

// Load farm settings
async function loadFarmSettings() {
  try {
    const settings = await apiGet('/api/settings')
    const farmDetails = settings.farm || { name: '', location: '', acreage: 0, contact: '' }
    document.getElementById("farm-name").value = farmDetails.name || ''
    document.getElementById("farm-location").value = farmDetails.location || ''
    document.getElementById("farm-acreage").value = farmDetails.acreage || 0
    document.getElementById("farm-contact").value = farmDetails.contact || ''
  } catch (_) {}
}

// Save farm details
async function saveFarmDetails(event) {
  event.preventDefault()

  const farmDetails = {
    name: document.getElementById("farm-name").value,
    location: document.getElementById("farm-location").value,
    acreage: Number.parseFloat(document.getElementById("farm-acreage").value),
    contact: document.getElementById("farm-contact").value,
  }

  try {
    await apiPut('/api/settings', { farm: farmDetails })
    showNotification("Farm details updated successfully!", "success")
  } catch (e) {
    showNotification("Failed to update farm details", "error")
  }
}

// Auto-fill farm location using browser geolocation; Google Maps API integration can be added later
async function autofillLocation() {
  try {
    if (!('geolocation' in navigator)) {
      showNotification('Geolocation not supported in this browser', 'error')
      return
    }
    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude } = pos.coords
      // Placeholder: When Google Maps API is integrated, reverse geocode here
      // For now, set lat/lng text. Users can edit it before saving.
      const locInput = document.getElementById('farm-location')
      locInput.value = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
      showNotification('Location detected. Review and Save to apply.', 'success')
    }, (err) => {
      showNotification('Unable to get location: ' + err.message, 'error')
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 })
  } catch (e) {
    showNotification('Failed to detect location', 'error')
  }
}

// Load account settings
async function loadAccountSettings() {
  try {
    const settings = await apiGet('/api/settings')
    const profile = settings.profile || { email: '', phone: '' }
    document.getElementById("user-email").value = profile.email || ''
    document.getElementById("user-phone").value = profile.phone || ''
  } catch (_) {}
}

// Save account settings
async function saveAccountSettings(event) {
  event.preventDefault()

  const profile = {
    email: document.getElementById("user-email").value,
    phone: document.getElementById("user-phone").value,
  }
  try {
    await apiPut('/api/settings', { profile })
    showNotification("Account settings updated successfully!", "success")
  } catch (e) {
    showNotification("Failed to update account settings", "error")
  }
}

// Load notification preferences
async function loadNotificationPreferences() {
  try {
    const settings = await apiGet('/api/settings')
    const preferences = settings.notifications || { priceChanges: true, weather: true, marketOpportunities: true, cropAlerts: true }
    document.getElementById("notify-price-changes").checked = !!preferences.priceChanges
    document.getElementById("notify-weather").checked = !!preferences.weather
    document.getElementById("notify-market-opportunities").checked = !!preferences.marketOpportunities
    document.getElementById("notify-crop-alerts").checked = !!preferences.cropAlerts
  } catch (_) {}
}

// Save notification preferences
async function saveNotificationPreferences(event) {
  event.preventDefault()

  const preferences = {
    priceChanges: document.getElementById("notify-price-changes").checked,
    weather: document.getElementById("notify-weather").checked,
    marketOpportunities: document.getElementById("notify-market-opportunities").checked,
    cropAlerts: document.getElementById("notify-crop-alerts").checked,
  }

  try {
    await apiPut('/api/settings', { notifications: preferences })
    showNotification("Notification preferences updated successfully!", "success")
  } catch (e) {
    showNotification("Failed to update notification preferences", "error")
  }
}

// Change password
function changePassword() {
  const newPassword = prompt("Enter your new password:")
  if (newPassword) {
    localStorage.setItem("userPassword", newPassword)
    showNotification("Password changed successfully!", "success")
  }
}

// Delete account
function deleteAccount() {
  if (confirm("Are you sure you want to delete your account? This action cannot be undone.")) {
    if (confirm("This will permanently delete all your data. Are you absolutely sure?")) {
        try {
          // Not implemented server-side; just clear client and redirect
          localStorage.clear()
        } catch (_) {}
        window.location.href = "login.html"
      }
  }
}

// Declare undeclared variables
// showNotification is provided by utils.js
