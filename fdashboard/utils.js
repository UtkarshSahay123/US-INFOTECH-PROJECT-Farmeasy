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

// Auth guard: ensure only logged-in farmers can access dashboard pages via JWT
try {
  const token = localStorage.getItem("authToken")
  if (!token) {
    window.location.replace("../fauth/flogin.html")
  }
} catch (e) {
  window.location.replace("../fauth/flogin.html")
}

// If user navigates back from login (bfcache), re-check and redirect
window.addEventListener('pageshow', () => {
  try {
    const token = localStorage.getItem('authToken')
    if (!token) {
      window.location.replace('../fauth/flogin.html')
    }
  } catch (_) {
    window.location.replace('../fauth/flogin.html')
  }
})

// Initialize page on load
document.addEventListener("DOMContentLoaded", async () => {
  initializePage()
  // preload user profile from API if possible
  try {
    const me = await apiGet("/api/me")
    localStorage.setItem("currentFarmer", JSON.stringify(me))
  } catch (_) {}
  await loadCropsData()
  await loadFarmDetails()
})

// Initialize page elements
function initializePage() {
  setActiveNavItem()
  loadUserProfile()
}

// Set active navigation item based on current page
function setActiveNavItem() {
  const currentPage = window.location.pathname.split("/").pop() || "index.html"
  const navItems = document.querySelectorAll(".nav-item")

  navItems.forEach((item) => {
    const href = item.getAttribute("href")
    if (href === currentPage || (currentPage === "" && href === "index.html")) {
      item.classList.add("active")
    } else {
      item.classList.remove("active")
    }
  })
}

// Load user profile information
function loadUserProfile() {
  const me = JSON.parse(localStorage.getItem("currentFarmer") || "null")
  const settings = JSON.parse(localStorage.getItem("farmSettings") || "null")
  const name = me?.name || "Farmer"
  const farmName = settings?.farm?.name || "My Farm"
  document.querySelectorAll(".user-name").forEach((el) => (el.textContent = name))
  document.querySelectorAll(".user-farm").forEach((el) => (el.textContent = farmName))
}

// Load crops from localStorage
async function loadCropsData() {
  try {
    const crops = await apiGet("/api/crops")
    localStorage.setItem("crops", JSON.stringify(crops))
    return crops
  } catch (e) {
    return JSON.parse(localStorage.getItem("crops") || "[]")
  }
}

// Save crops to localStorage
async function saveCropsData(crops) {
  // Sync local cache (optional) and no-op server bulk save for now
  localStorage.setItem("crops", JSON.stringify(crops))
}

// Load farm details from localStorage
async function loadFarmDetails() {
  try {
    const settings = await apiGet("/api/settings")
    localStorage.setItem("farmSettings", JSON.stringify(settings))
    const farmDetails = settings.farm || { name: "My Farm", location: "", acreage: 0, contact: "" }
    localStorage.setItem("farmDetails", JSON.stringify(farmDetails))
    return farmDetails
  } catch (e) {
    return JSON.parse(localStorage.getItem("farmDetails") || "{}")
  }
}

// Save farm details to localStorage
async function saveFarmDetails(details) {
  try {
    const updated = await apiPut("/api/settings", { farm: details })
    localStorage.setItem("farmSettings", JSON.stringify(updated))
    localStorage.setItem("farmDetails", JSON.stringify(updated.farm || details))
  } catch (e) {
    // fallback to local cache
    localStorage.setItem("farmDetails", JSON.stringify(details))
  }
}

// Format currency
function formatCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value)
}

// Format date
function formatDate(date) {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(date))
}

// Get status badge class
function getStatusClass(status) {
  switch (status) {
    case "Planted":
      return "status-planted"
    case "Growing":
      return "status-growing"
    case "Harvest Ready":
      return "status-harvest"
    default:
      return "status-planted"
  }
}

// Get status icon
function getStatusIcon(status) {
  switch (status) {
    case "Planted":
      return "🌱"
    case "Growing":
      return "🌿"
    case "Harvest Ready":
      return "🌾"
    default:
      return "🌱"
  }
}

// Logout function
function logout() {
  if (confirm("Are you sure you want to logout?")) {
    try {
      localStorage.removeItem("currentFarmer")
      localStorage.removeItem("authToken")
      localStorage.removeItem("farmSettings")
      localStorage.removeItem("farmDetails")
      localStorage.removeItem("crops")
    } catch (e) {}
    // Prevent returning to this page via Back button
    window.location.replace("../fauth/flogin.html")
  }
}

// Show notification
function showNotification(message, type = "success") {
  const notification = document.createElement("div")
  notification.className = `notification notification-${type}`
  notification.textContent = message
  notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 16px 24px;
        background-color: ${type === "success" ? "#2ecc71" : type === "error" ? "#e74c3c" : "#3498db"};
        color: white;
        border-radius: 8px;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
        z-index: 2000;
        animation: slideIn 0.3s ease;
    `

  document.body.appendChild(notification)

  setTimeout(() => {
    notification.style.animation = "slideOut 0.3s ease"
    setTimeout(() => notification.remove(), 300)
  }, 3000)
}

// Add animation styles
const style = document.createElement("style")
style.textContent = `
    @keyframes slideIn {
        from {
            transform: translateX(400px);
            opacity: 0;
        }
        to {
            transform: translateX(0);
            opacity: 1;
        }
    }
    
    @keyframes slideOut {
        from {
            transform: translateX(0);
            opacity: 1;
        }
        to {
            transform: translateX(400px);
            opacity: 0;
        }
    }
`
document.head.appendChild(style)

// -------------- API helpers --------------
async function apiGet(url) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!resp.ok) throw new Error(`GET ${url} failed`)
  return resp.json()
}

async function apiPost(url, body) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  if (!resp.ok) throw new Error(`POST ${url} failed`)
  return resp.json()
}

async function apiPut(url, body) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  if (!resp.ok) throw new Error(`PUT ${url} failed`)
  return resp.json()
}

async function apiDelete(url) {
  const token = localStorage.getItem('authToken')
  const resp = await apiFetch(url, { method: 'DELETE', headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!resp.ok) throw new Error(`DELETE ${url} failed`)
  return resp.json()
}
