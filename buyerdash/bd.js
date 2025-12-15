// Simple auth guard: redirect to buyer login if not authenticated
try {
  if (typeof window !== 'undefined') {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' || !!localStorage.getItem('authToken')
    if (!isLoggedIn) {
      window.location.replace('../Buyerlogin/buy.html')
    }
  }
} catch (e) {
  // If storage not accessible, redirect as a safe default
  if (typeof window !== 'undefined') {
    window.location.replace('../Buyerlogin/buy.html')
  }
}

// If user navigates back (bfcache), verify auth and redirect
window.addEventListener('pageshow', () => {
  try {
    const isLoggedIn = localStorage.getItem('isLoggedIn') === 'true' || !!localStorage.getItem('authToken')
    if (!isLoggedIn) {
      window.location.replace('../Buyerlogin/buy.html')
    }
  } catch (_) {
    window.location.replace('../Buyerlogin/buy.html')
  }
})

// Logout function for buyer dashboard
function buyerLogout() {
  try {
    localStorage.removeItem('userLogin')
    localStorage.removeItem('userAccount')
    localStorage.removeItem('isLoggedIn')
    localStorage.removeItem('authToken')
    localStorage.removeItem('currentBuyer')
    localStorage.removeItem('purchaseOffer')
    localStorage.removeItem('selectedOffer')
    localStorage.removeItem('selectedTransport')
    localStorage.removeItem('transportationDetails')
  } catch (e) {}
  // Prevent return via Back button
  window.location.replace('../Buyerlogin/buy.html')
}

// Offers will be fetched from the backend
let allOffers = []
let offersLoading = false

// Transportation options
const transportOptions = [
  { id: 1, name: 'Agri-Logistics', price: '$60.00', delivery: 'Estimated delivery: Jan 25-27', icon: '🚚', color: '#22c55e' },
  { id: 2, name: 'Farm-to-Market Express', price: '$75.00', delivery: 'Next Day Delivery', icon: '🚛', color: '#f59e0b' },
  { id: 3, name: 'Green Haul', price: '$40.00', delivery: 'Estimated delivery: Jan 28-30', icon: '🌱', color: '#10b981' },
  { id: 4, name: 'CropCarriers', price: '$55.00', delivery: 'Estimated delivery: Jan 25-26', icon: '📦', color: '#3b82f6' },
]

let currentPage = 1
let selectedTransportId = null
let recommendedMatches = []
let activeRecommendationContext = null
let cachedOrders = []
let buyerNotifications = []

function normalizePriceUnit(unit) {
  if (!unit) return 'Rs./kg'
  const trimmed = unit.toString().trim().toLowerCase()
  if (trimmed.includes('ton')) return 'Rs./ton'
  return trimmed.includes('kg') ? 'Rs./kg' : unit
}

function formatDistance(value) {
  const km = Number(value)
  if (!Number.isFinite(km) || km <= 0) return null
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`
}

function mapRecommendationToOffer(rec) {
  const quantityAmount = Number(rec?.quantity?.amount ?? 0)
  const quantityUnit = rec?.quantity?.unit || 'kg'
  const priceAmount = Number(rec?.price?.amount ?? 0)
  const priceUnit = normalizePriceUnit(rec?.price?.unit)
  const distanceValue = Number.isFinite(Number(rec?.distanceKm)) ? Number(rec.distanceKm) : null
  const distanceText = distanceValue != null ? formatDistance(distanceValue) : null
  return {
    id: rec?.cropId || rec?.farmerId || Math.random().toString(36).slice(2),
    title: rec?.cropName || rec?.cropType || 'Crop',
    quantityAmount,
    quantityUnit,
    quantity: quantityAmount ? `${quantityAmount} ${quantityUnit}` : '',
    priceAmount,
    priceUnit,
    price: priceAmount ? `${priceAmount} ${priceUnit}` : '',
    farmer: rec?.farmerName || rec?.farmer || 'Farmer',
    location: rec?.farmerLocation || '',
    score: typeof rec?.score === 'number' ? rec.score : null,
    distanceKm: distanceValue,
    distanceText,
    mapsLink: rec?.mapsLink || '',
    image: 'https://images.unsplash.com/photo-1524592094714-0f0654e20314?w=200&h=200&fit=crop',
    contactEmail: rec?.farmerEmail || '',
  }
}

function formatDateTime(value) {
  if (!value) return ''
  try {
    return new Intl.DateTimeFormat('en-IN', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch (e) {
    return value
  }
}

async function fetchAndRenderOffers(search = '') {
  try {
    offersLoading = true
    recommendedMatches = []
    activeRecommendationContext = null
    const container = document.getElementById('offers-grid')
    if (container) container.innerHTML = '<div class="offer-details">Loading offers...</div>'

    const token = localStorage.getItem('authToken')
    const params = search ? `?q=${encodeURIComponent(search)}` : ''
    const res = await fetch(`${getApiBase()}/api/offers${params}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error('Failed to fetch offers')
    const data = await res.json()
    // Normalize to UI-friendly fields expected by renderer
    allOffers = (Array.isArray(data) ? data : []).map((o) => ({
      id: o.id || o._id || Math.random().toString(36).slice(2),
      title: o.title || o.name || 'Crop',
      quantityAmount: Number(o.quantityAmount ?? 0),
      quantityUnit: o.quantityUnit || 'kg',
      quantity: o.quantityDisplay || (o.quantityAmount ? `${o.quantityAmount} ${o.quantityUnit || 'kg'}` : ''),
      priceAmount: Number(o.priceAmount ?? 0),
      priceUnit: o.priceUnit || 'Rs./kg',
      price: o.priceDisplay || (o.priceAmount ? `${o.priceAmount} ${o.priceUnit || 'Rs./kg'}` : ''),
      farmer: o.farmer || 'Farmer',
      location: o.location || o.farmerLocation || '',
      score: null,
      distanceKm: typeof o.distanceKm === 'number' ? o.distanceKm : null,
      image: o.image || 'https://images.unsplash.com/photo-1542834369-f10ebf06d3cb?w=200&h=200&fit=crop',
      distanceText: formatDistance(o.distanceKm),
      mapsLink: o.mapsLink || '',
    }))
  } catch (e) {
    console.error(e)
    allOffers = []
  } finally {
    offersLoading = false
    renderOffers()
  }
}
// Page Navigation
function goToPage(pageNumber, options = {}) {
  document.querySelectorAll('.page').forEach((page) => page.classList.remove('active'))
  document.getElementById(`page-${pageNumber}`).classList.add('active')
  currentPage = pageNumber

  if (pageNumber === 2) {
    if ((recommendedMatches.length && !options.forceFetch) || options.skipFetch) {
      renderOffers()
    } else {
      fetchAndRenderOffers()
    }
  } else if (pageNumber === 3) {
    renderTransportOptions()
  } else if (pageNumber === 5) {
    displayConfirmation()
  } else if (pageNumber === 7 && !options.skipNotificationsFetch) {
    renderNotifications()
  }
}

// Page 1: Handle Purchase Offer Submit
function handlePurchaseSubmit(event) {
  event.preventDefault()

  const cropType = document.getElementById("cropType").value
  const quantity = document.getElementById("quantity").value
  const quantityUnit = document.getElementById("quantityUnit")?.value || "kg"
  const price = document.getElementById("price").value
  const priceUnit = document.getElementById("priceUnit")?.value || "Rs./kg"

  if (cropType && quantity && price) {
    const quantityDisplay = `${quantity} ${quantityUnit}`
    const priceDisplay = `${price} ${priceUnit}`
    const purchaseOffer = {
      cropType,
      quantity: quantityDisplay,
      price: priceDisplay,
      quantityAmount: Number(quantity),
      quantityUnit,
      priceAmount: Number(price),
      priceUnit,
    }
    localStorage.setItem("purchaseOffer", JSON.stringify(purchaseOffer))
    // Persist to backend as an order
    createOrder(purchaseOffer)
      .then((result) => {
        activeRecommendationContext = {
          cropType: purchaseOffer.cropType,
          quantity: purchaseOffer.quantity,
          price: purchaseOffer.price,
        }
        recommendedMatches = Array.isArray(result?.recommendations) ? result.recommendations : []
        if (recommendedMatches.length) {
          allOffers = recommendedMatches.map(mapRecommendationToOffer)
          try {
            localStorage.setItem('latestOrderRecommendations', JSON.stringify({
              timestamp: Date.now(),
              orderId: result.id,
              matches: recommendedMatches,
            }))
          } catch (_) {}
        } else {
          allOffers = []
        }
        goToPage(2, { skipFetch: true })
      })
      .catch((err) => {
        console.error('Failed to create order', err)
        recommendedMatches = []
        activeRecommendationContext = null
        goToPage(2)
      })
  }
}

async function createOrder(p) {
  const token = localStorage.getItem('authToken')
  const body = {
    cropType: p.cropType,
    quantityAmount: p.quantityAmount,
    quantityUnit: p.quantityUnit,
    priceAmount: p.priceAmount,
    priceUnit: p.priceUnit,
  }
  const res = await fetch(`${getApiBase()}/api/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error('Order create failed')
  const data = await res.json()
  return data
}

// Page 2: Render Farmer Offers
function renderOffers() {
  const offersGrid = document.getElementById("offers-grid")
  if (!offersGrid) return
  offersGrid.innerHTML = ''

  if (recommendedMatches.length) {
    const banner = document.createElement('div')
    banner.className = 'recommendation-banner'
    const heading = document.createElement('strong')
    heading.textContent = 'Smart matches ready'
    const contextParts = []
    if (activeRecommendationContext?.cropType) contextParts.push(activeRecommendationContext.cropType)
    if (activeRecommendationContext?.quantity) contextParts.push(activeRecommendationContext.quantity)
    if (activeRecommendationContext?.price) contextParts.push(activeRecommendationContext.price)
    const description = document.createElement('span')
    let message = `: ${recommendedMatches.length} farmers closely match your purchase offer`
    if (contextParts.length) {
      message += ` (${contextParts.join(' • ')})`
    }
    message += '.'
    description.textContent = message
    banner.appendChild(heading)
    banner.appendChild(description)
    offersGrid.appendChild(banner)
  }

  if (!allOffers.length) {
    const empty = document.createElement('div')
    empty.className = 'offer-details'
    empty.textContent = recommendedMatches.length ? 'No additional offers beyond the AI matches yet.' : 'No offers available yet.'
    offersGrid.appendChild(empty)
    return
  }

  allOffers.forEach((offer) => {
    const offerCard = document.createElement('div')
    offerCard.className = 'offer-card'

    const image = document.createElement('img')
    image.src = offer.image
    image.alt = offer.title
    image.className = 'offer-image'
    offerCard.appendChild(image)

    const content = document.createElement('div')
    content.className = 'offer-content'

    const infoBlock = document.createElement('div')

    const title = document.createElement('div')
    title.className = 'offer-title'
    title.textContent = offer.title
    infoBlock.appendChild(title)

    const details = document.createElement('div')
    details.className = 'offer-details'
    const hasQuantity = offer.quantity && offer.quantity.trim().length
    const hasPrice = offer.price && offer.price.toString().trim().length
    if (hasQuantity && hasPrice) {
      details.textContent = `${offer.quantity} at ${offer.price}`
    } else if (hasQuantity) {
      details.textContent = offer.quantity
    } else if (hasPrice) {
      details.textContent = offer.price
    } else {
      details.textContent = ''
    }
    infoBlock.appendChild(details)

    if (offer.farmer) {
      const farmerEl = document.createElement('div')
      farmerEl.className = 'offer-details'
      farmerEl.textContent = `From ${offer.farmer}`
      infoBlock.appendChild(farmerEl)
    }

    if (offer.location) {
      const locationEl = document.createElement('div')
      locationEl.className = 'offer-details'
      locationEl.textContent = `📍 ${offer.location}`
      infoBlock.appendChild(locationEl)
    }

    const formattedDistance = offer.distanceText || formatDistance(offer.distanceKm)
    if (formattedDistance) {
      const distanceEl = document.createElement('div')
      distanceEl.className = 'offer-details'
      distanceEl.textContent = `~${formattedDistance} away`
      infoBlock.appendChild(distanceEl)
    }

    content.appendChild(infoBlock)

    const actions = document.createElement('div')
    actions.className = 'offer-actions'

    if (typeof offer.score === 'number') {
      const scorePill = document.createElement('span')
      scorePill.className = 'match-pill'
      scorePill.textContent = `${Math.round(offer.score * 100)}% match`
      actions.appendChild(scorePill)
    }

    if (offer.contactEmail) {
      const contactLink = document.createElement('a')
      contactLink.className = 'view-btn contact-link'
      contactLink.href = `mailto:${offer.contactEmail}`
      contactLink.textContent = 'Contact'
      actions.appendChild(contactLink)
    }

    if (offer.mapsLink) {
      const mapLink = document.createElement('a')
      mapLink.className = 'view-btn contact-link map-link'
      mapLink.href = offer.mapsLink
      mapLink.target = '_blank'
      mapLink.rel = 'noopener noreferrer'
      mapLink.textContent = formattedDistance ? `View route (${formattedDistance})` : 'View on map'
      actions.appendChild(mapLink)
    }

    const viewBtn = document.createElement('button')
    viewBtn.className = 'view-btn'
    viewBtn.textContent = 'View Offer →'
    viewBtn.addEventListener('click', () => selectOffer(offer.id))
    actions.appendChild(viewBtn)

    content.appendChild(actions)
    offerCard.appendChild(content)
    offersGrid.appendChild(offerCard)
  })
}

function selectOffer(offerId) {
  const targetId = offerId != null ? String(offerId) : ''
  const offer = allOffers.find((o) => String(o.id) === targetId)
  localStorage.setItem("selectedOffer", JSON.stringify(offer))
  goToPage(3)
}

function filterOffers() {
  const searchTerm = document.getElementById("search-input").value.toLowerCase()
  // Query the backend for search to keep list fresh
  fetchAndRenderOffers(searchTerm)
}

function sortOffers(sortType) {
  if (sortType === "price-low") {
    allOffers.sort((a, b) => {
      const priceA = Number.isFinite(a.priceAmount) ? a.priceAmount : Number.parseFloat(String(a.price || '').replace(/[^0-9.]/g, ""))
      const priceB = Number.isFinite(b.priceAmount) ? b.priceAmount : Number.parseFloat(String(b.price || '').replace(/[^0-9.]/g, ""))
      return (priceA || 0) - (priceB || 0)
    })
  } else if (sortType === "price-high") {
    allOffers.sort((a, b) => {
      const priceA = Number.isFinite(a.priceAmount) ? a.priceAmount : Number.parseFloat(String(a.price || '').replace(/[^0-9.]/g, ""))
      const priceB = Number.isFinite(b.priceAmount) ? b.priceAmount : Number.parseFloat(String(b.price || '').replace(/[^0-9.]/g, ""))
      return (priceB || 0) - (priceA || 0)
    })
  }
  renderOffers()
}

// ========== Orders Page ==========
function openOrders() {
  goToPage(6)
  fetchAndRenderOrders()
}

function openMyOffers() {
  goToPage(7, { skipNotificationsFetch: true })
  const list = document.getElementById('my-offers-list')
  if (list) list.innerHTML = '<div class="offer-details">Loading notifications...</div>'
  fetchAndRenderNotifications()
}

async function fetchAndRenderOrders() {
  const list = document.getElementById('orders-list')
  if (list) list.innerHTML = '<div class="offer-details">Loading orders...</div>'
  try {
    const token = localStorage.getItem('authToken')
    const res = await fetch(`${getApiBase()}/api/orders`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error('Failed to load orders')
    const orders = await res.json()
    renderOrders(orders)
  } catch (e) {
    console.error(e)
    if (list) list.innerHTML = '<div class="offer-details">Failed to load orders.</div>'
  }
}

async function fetchAndRenderNotifications() {
  const list = document.getElementById('my-offers-list')
  if (list && list.innerHTML.trim() === '') {
    list.innerHTML = '<div class="offer-details">Loading notifications...</div>'
  }
  try {
    const token = localStorage.getItem('authToken')
    const res = await fetch(`${getApiBase()}/api/notifications`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error('Failed to load notifications')
    const data = await res.json()
    buyerNotifications = Array.isArray(data) ? data : []
    renderNotifications()
    const unreadIds = buyerNotifications.filter((n) => !n.read && n.id).map((n) => n.id)
    if (unreadIds.length) {
      markNotificationsRead(unreadIds)
    }
  } catch (e) {
    console.error(e)
    if (list) list.innerHTML = '<div class="offer-details">Failed to load notifications.</div>'
  }
}

function renderOrders(orders) {
  const list = document.getElementById('orders-list')
  if (!list) return
  list.innerHTML = ''
  cachedOrders = Array.isArray(orders) ? orders : []
  if (!orders || !orders.length) {
    list.innerHTML = '<div class="offer-details">No orders yet.</div>'
    return
  }
  cachedOrders.forEach(o => {
    const card = document.createElement('div')
    card.className = 'offer-card'
    const cropAttr = String(o.cropType || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    const idAttr = String(o.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")
    card.innerHTML = `
      <div class="row-between">
        <div>
          <div class="offer-title">${o.cropType}</div>
          <div class="offer-details">${o.quantityDisplay || `${o.quantityAmount} ${o.quantityUnit}`} at ${o.priceDisplay || `${o.priceAmount} ${o.priceUnit}`}</div>
          <div class="offer-details">Status: ${o.status}</div>
        </div>
        <div class="btn-row">
          <button class="view-btn" onclick="viewOrderMatches('${idAttr}')">AI matches</button>
          <button class="view-btn" onclick="openOffersForOrder('${cropAttr}')">Offers available</button>
          <button class="view-btn" onclick="openReceivedOffersForOrder('${cropAttr}')">Received offers</button>
          <button class="delete-btn" onclick="deleteOrder('${idAttr}')">Delete</button>
        </div>
      </div>
    `
    list.appendChild(card)
  })
}

function renderNotifications() {
  const list = document.getElementById('my-offers-list')
  if (!list) return
  list.innerHTML = ''

  if (!buyerNotifications.length) {
    list.innerHTML = '<div class="offer-details">No notifications yet.</div>'
    return
  }

  buyerNotifications.forEach((notification) => {
    const card = document.createElement('div')
    card.className = 'offer-card notification-card'

    const content = document.createElement('div')
    content.className = 'offer-content'

    const info = document.createElement('div')

    const title = document.createElement('div')
    title.className = 'offer-title'
    title.textContent = notification.metadata?.cropName
      ? `Interest in ${notification.metadata.cropName}`
      : 'New notification'
    info.appendChild(title)

    const message = document.createElement('div')
    message.className = 'offer-details'
    message.textContent = notification.message
    info.appendChild(message)

    const meta = document.createElement('div')
    meta.className = 'offer-details'
    const from = notification.senderName ? `From ${notification.senderName}` : 'Farmer interest'
    const when = formatDateTime(notification.createdAt)
    meta.textContent = when ? `${from} • ${when}` : from
    info.appendChild(meta)

    content.appendChild(info)

    const actions = document.createElement('div')
    actions.className = 'offer-actions'

    const viewBtn = document.createElement('button')
    viewBtn.className = 'view-btn'
    viewBtn.textContent = 'View order'
    viewBtn.addEventListener('click', () => {
      const crop = notification.metadata?.cropName || ''
      if (notification.metadata?.orderId) {
        openOrders()
      } else if (crop) {
        openOffersForOrder(crop)
      } else {
        openOrders()
      }
    })
    actions.appendChild(viewBtn)

    if (!notification.read) {
      const status = document.createElement('span')
      status.className = 'match-pill unread-pill'
      status.textContent = 'New'
      actions.appendChild(status)
    }

    content.appendChild(actions)
    card.appendChild(content)
    list.appendChild(card)
  })
}

async function viewOrderMatches(orderId) {
  if (!orderId) return
  try {
    const order = cachedOrders.find((o) => String(o.id) === String(orderId)) || null
    if (order) {
      activeRecommendationContext = {
        cropType: order.cropType,
        quantity: order.quantityDisplay || `${order.quantityAmount} ${order.quantityUnit}`,
        price: order.priceDisplay || `${order.priceAmount} ${order.priceUnit}`,
      }
    } else {
      activeRecommendationContext = null
    }
    const token = localStorage.getItem('authToken')
    const res = await fetch(`${getApiBase()}/api/orders/${encodeURIComponent(orderId)}/recommendations`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error('Failed to load matches')
    const data = await res.json()
    recommendedMatches = Array.isArray(data?.recommendations) ? data.recommendations : []
    if (recommendedMatches.length) {
      allOffers = recommendedMatches.map(mapRecommendationToOffer)
      try {
        localStorage.setItem('latestOrderRecommendations', JSON.stringify({
          timestamp: Date.now(),
          orderId,
          matches: recommendedMatches,
        }))
      } catch (_) {}
      goToPage(2, { skipFetch: true })
    } else {
      activeRecommendationContext = null
      alert('No AI matches found yet. We will keep looking for you.')
    }
  } catch (e) {
    console.error(e)
    activeRecommendationContext = null
    alert('Failed to load matches for this order.')
  }
}

function openOffersForOrder(crop) {
  goToPage(2)
  const input = document.getElementById('search-input')
  if (input) input.value = crop || ''
  fetchAndRenderOffers(crop || '')
}

function openReceivedOffersForOrder(crop) {
  // Placeholder: wire to a dedicated Received Offers page or API when available
  alert(`Received offers for ${crop || 'this order'} will appear here soon.`)
}

async function markNotificationsRead(ids) {
  if (!Array.isArray(ids) || !ids.length) return
  try {
    const token = localStorage.getItem('authToken')
    await fetch(`${getApiBase()}/api/notifications/mark-read`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ ids }),
    })
  } catch (e) {
    console.error(e)
  }
}

async function deleteOrder(orderId) {
  try {
    if (!orderId) return
    const confirmed = window.confirm('Delete this order? This cannot be undone.')
    if (!confirmed) return
    const token = localStorage.getItem('authToken')
    const res = await fetch(`${getApiBase()}/api/orders/${encodeURIComponent(orderId)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.error || 'Failed to delete order')
    }
    // Refresh orders list
    fetchAndRenderOrders()
  } catch (e) {
    console.error(e)
    alert(e.message || 'Failed to delete order')
  }
}

// Determine API base to support running the HTML from file:// or different host
function getApiBase() {
  try {
    if (typeof window !== 'undefined') {
      // Allow manual override via localStorage for debugging/config
      try {
        const override = localStorage.getItem('apiBase')
        if (override && /^https?:\/\//i.test(override)) return override.replace(/\/$/, '')
      } catch (_) {}
      if (window.location.protocol === 'file:' || window.location.origin === 'null') {
        return 'http://localhost:3000'
      }
      const h = window.location.hostname
      const p = window.location.port
      if ((h === 'localhost' || h === '127.0.0.1' || h === '::1') && p !== '3000') {
        return 'http://localhost:3000'
      }
    }
  } catch (_) {}
  return '' // same-origin
}

// Page 3: Render Transportation Options
function renderTransportOptions() {
  const transportContainer = document.getElementById("transport-options")
  transportContainer.innerHTML = ""

  transportOptions.forEach((option) => {
    const card = document.createElement("div")
    card.className = `transport-card ${selectedTransportId === option.id ? "selected" : ""}`
    card.onclick = () => selectTransport(option.id)
    card.innerHTML = `
            <div class="transport-icon" style="background-color: ${option.color}20">
                ${option.icon}
            </div>
            <div class="transport-info">
                <div class="transport-name">${option.name}</div>
                <div class="transport-price">${option.price}</div>
                <div class="transport-delivery">${option.delivery}</div>
            </div>
            <div class="radio-button ${selectedTransportId === option.id ? "selected" : ""}"></div>
        `
    transportContainer.appendChild(card)
  })
}

function selectTransport(transportId) {
  selectedTransportId = transportId
  document.getElementById("confirm-transport-btn").disabled = false
  renderTransportOptions()
}

function sortTransport(sortType) {
  if (sortType === "price-low") {
    transportOptions.sort((a, b) => Number.parseFloat(String(a.price).replace(/[^0-9.]/g, "")) - Number.parseFloat(String(b.price).replace(/[^0-9.]/g, "")))
  } else if (sortType === "price-high") {
    transportOptions.sort((a, b) => Number.parseFloat(String(b.price).replace(/[^0-9.]/g, "")) - Number.parseFloat(String(a.price).replace(/[^0-9.]/g, "")))
  }
  renderTransportOptions()
}

function confirmTransportation() {
  if (selectedTransportId) {
    const selected = transportOptions.find((t) => t.id === selectedTransportId)
    localStorage.setItem("selectedTransport", JSON.stringify(selected))
    goToPage(4)
  }
}

// Page 4: Handle Transportation Details Submit
function handleDetailsSubmit(event) {
  event.preventDefault()

  const vehicleName = document.getElementById("vehicleName").value
  const licensePlate = document.getElementById("licensePlate").value
  const driverName = document.getElementById("driverName").value
  const driverContact = document.getElementById("driverContact").value

  if (vehicleName && licensePlate) {
    const details = { vehicleName, licensePlate, driverName, driverContact }
    localStorage.setItem("transportationDetails", JSON.stringify(details))
    goToPage(5)
  }
}

// Page 5: Display Confirmation
function displayConfirmation() {
  const purchaseOffer = JSON.parse(localStorage.getItem("purchaseOffer"))
  const selectedOffer = JSON.parse(localStorage.getItem("selectedOffer"))
  const selectedTransport = JSON.parse(localStorage.getItem("selectedTransport"))
  const transportDetails = JSON.parse(localStorage.getItem("transportationDetails"))

  // Purchase Offer Summary
  document.getElementById("summary-crop").textContent = purchaseOffer.cropType
  document.getElementById("summary-quantity").textContent = purchaseOffer.quantity
  document.getElementById("summary-price").textContent = purchaseOffer.price

  // Selected Farmer Offer
  document.getElementById("summary-offer-crop").textContent = selectedOffer.title
  document.getElementById("summary-farmer").textContent = selectedOffer.farmer
  document.getElementById("summary-offer-quantity").textContent = selectedOffer.quantity
  const summaryDistanceEl = document.getElementById('summary-distance')
  const summaryMapLink = document.getElementById('summary-map-link')
  if (summaryDistanceEl) {
    const distanceText = selectedOffer?.distanceText || formatDistance(selectedOffer?.distanceKm)
    summaryDistanceEl.textContent = distanceText || 'Not available'
  }
  if (summaryMapLink) {
    if (selectedOffer?.mapsLink) {
      summaryMapLink.href = selectedOffer.mapsLink
      summaryMapLink.style.display = 'inline'
    } else {
      summaryMapLink.removeAttribute('href')
      summaryMapLink.style.display = 'none'
    }
  }

  // Transportation Details
  document.getElementById("summary-transport").textContent = selectedTransport.name
  document.getElementById("summary-vehicle").textContent = transportDetails.vehicleName
  document.getElementById("summary-plate").textContent = transportDetails.licensePlate
  document.getElementById("summary-driver").textContent = transportDetails.driverName || "Not provided"
}

function completeOrder() {
  alert("Order completed successfully!")
  // Clear localStorage
  localStorage.clear()
  // Go back to page 1
  goToPage(1)
  document.getElementById("purchase-form").reset()
}

// Initialize
document.addEventListener("DOMContentLoaded", () => {
  // Block back navigation while authenticated (so user can't go back to login/home without logout)
  try {
    const token = localStorage.getItem('authToken')
    if (token) {
      // Push a new state and on back, push forward again
      history.pushState(null, '', window.location.href)
      window.addEventListener('popstate', function () {
        history.pushState(null, '', window.location.href)
      })
    }
  } catch (_) {}

  // If coming from profile or external link with a hash, open the relevant tab
  const h = (window.location.hash || '').toLowerCase()
  if (h === '#orders') {
    // open orders page
    goToPage(6)
    fetchAndRenderOrders()
    return
  }
  if (h === '#myoffers' || h === '#offers') {
    goToPage(7, { skipNotificationsFetch: true })
    fetchAndRenderNotifications()
    return
  }

  goToPage(1)
})