(function () {
  const MODAL_ID = 'recommendations-modal'
  const BODY_ID = 'recommendations-body'
  let primaryActionHandler = null

  function getModal() {
    return document.getElementById(MODAL_ID)
  }

  function getBody(modal) {
    if (!modal) return null
    return modal.querySelector(`#${BODY_ID}`)
  }

  function formatQuantity(qty) {
    if (!qty || (qty.amount === undefined && qty.unit === undefined)) return 'Quantity not specified'
    const amount = Number(qty.amount)
    const amountText = Number.isFinite(amount) && amount > 0 ? amount.toLocaleString('en-IN') : 'Quantity not specified'
    const unitText = qty.unit ? ` ${qty.unit}` : ''
    return `${amountText}${unitText}`.trim()
  }

  function formatPrice(price) {
    if (!price || (price.amount === undefined && price.unit === undefined)) return 'No price shared'
    const amount = Number(price.amount)
    const amountText = Number.isFinite(amount) && amount > 0 ? amount.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : 'No price shared'
    const unitText = price.unit ? ` ${price.unit}` : ''
    if (amountText === 'No price shared') return amountText
    return `${amountText}${unitText}`.trim()
  }

  function formatDistance(km) {
    const value = Number(km)
    if (!Number.isFinite(value) || value <= 0) return null
    return value < 1 ? `${Math.round(value * 1000)} m` : `${value.toFixed(1)} km`
  }

  async function notifyBuyerInterest(item, button) {
    if (!item || !item.buyerId) return
    const payload = {
      buyerId: item.buyerId,
      orderId: item.orderId || null,
      cropName: item.cropType || null,
    }

    const originalText = button.textContent
    button.disabled = true
    button.textContent = 'Sending...'

    try {
      await apiPost('/api/notifications/contact', payload)
      button.textContent = 'Interest sent'
      button.classList.add('success')
      if (typeof showNotification === 'function') {
        showNotification('Buyer has been notified about your interest.', 'success')
      }
    } catch (e) {
      console.error(e)
      button.disabled = false
      button.textContent = originalText
      if (typeof showNotification === 'function') {
        showNotification('Failed to notify buyer. Please try again.', 'error')
      }
    }
  }

  function renderBuyerCard(item) {
    const card = document.createElement('div')
    card.className = 'recommendation-card'

    const header = document.createElement('div')
    header.className = 'recommendation-card__header'

    const name = document.createElement('h3')
    name.className = 'recommendation-card__title'
    name.textContent = item.buyerName || 'Buyer'
    header.appendChild(name)

    if (typeof item.score === 'number') {
      const badge = document.createElement('span')
      badge.className = 'score-pill'
      badge.textContent = `${Math.round(item.score * 100)}% match`
      header.appendChild(badge)
    }

    card.appendChild(header)

    const wants = document.createElement('p')
    wants.className = 'recommendation-text'
    wants.textContent = `${item.cropType || 'Crop'} • Needs ${formatQuantity(item.quantity)}`
    card.appendChild(wants)

    const budget = document.createElement('p')
    budget.className = 'recommendation-text'
    budget.textContent = `Budget: ${formatPrice(item.price)}`
    card.appendChild(budget)

  const meta = document.createElement('p')
  meta.className = 'recommendation-meta'
  const locationLabel = item.buyerLocation ? `Location: ${item.buyerLocation}` : 'Location not provided'
  const formattedDistance = formatDistance(item.distanceKm)
  const distanceText = formattedDistance ? ` • ~${formattedDistance} away` : ''
  meta.textContent = `${locationLabel}${distanceText}`
  card.appendChild(meta)

    const actions = document.createElement('div')
    actions.className = 'recommendation-actions'

    const contactBtn = document.createElement('button')
    contactBtn.type = 'button'
    contactBtn.className = 'btn btn-primary btn-compact'
    contactBtn.textContent = 'Contact buyer'
    contactBtn.addEventListener('click', () => notifyBuyerInterest(item, contactBtn))
    actions.appendChild(contactBtn)

    if (item.mapsLink) {
      const mapLink = document.createElement('a')
      mapLink.className = 'btn btn-secondary-outline btn-compact'
      mapLink.href = item.mapsLink
      mapLink.target = '_blank'
      mapLink.rel = 'noopener noreferrer'
      mapLink.textContent = formattedDistance ? `View route (${formattedDistance})` : 'View on map'
      actions.appendChild(mapLink)
    }

    if (item.buyerEmail) {
      const emailLink = document.createElement('a')
      emailLink.className = 'btn btn-secondary-outline btn-compact'
      emailLink.href = `mailto:${encodeURIComponent(item.buyerEmail)}`
      emailLink.textContent = 'Send email'
      actions.appendChild(emailLink)
    }

    card.appendChild(actions)

    return card
  }

  function ensureButtons(modal) {
    if (!modal || modal.dataset.listenersBound === 'true') return
    const closeBtn = modal.querySelector('[data-action="close-modal"]')
    const primaryBtn = modal.querySelector('[data-action="primary-modal"]')

    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        closeModal()
      })
    }

    if (primaryBtn) {
      primaryBtn.addEventListener('click', () => {
        if (typeof primaryActionHandler === 'function') {
          const handler = primaryActionHandler
          primaryActionHandler = null
          handler()
        }
      })
    }

    modal.dataset.listenersBound = 'true'
  }

  function openModal({ title, subtitle, recommendations, emptyMessage, primary }) {
    const modal = getModal()
    if (!modal) return
    ensureButtons(modal)

    const body = getBody(modal)
    if (!body) return
    body.innerHTML = ''

    const titleEl = modal.querySelector('[data-modal-title]')
    if (titleEl) titleEl.textContent = title || 'Recommendations'

    const subtitleEl = modal.querySelector('[data-modal-subtitle]')
    if (subtitleEl) subtitleEl.textContent = subtitle || ''

    if (Array.isArray(recommendations) && recommendations.length) {
      recommendations.forEach((rec) => {
        body.appendChild(renderBuyerCard(rec))
      })
    } else {
      const empty = document.createElement('div')
      empty.className = 'recommendation-empty'
      empty.textContent = emptyMessage || 'No matches found yet. Check back soon.'
      body.appendChild(empty)
    }

    const primaryBtn = modal.querySelector('[data-action="primary-modal"]')
    if (primary && typeof primary.handler === 'function') {
      primaryActionHandler = () => {
        closeModal()
        primary.handler()
      }
      if (primaryBtn) {
        primaryBtn.textContent = primary.label || 'Continue'
        primaryBtn.style.display = 'inline-flex'
      }
    } else if (primaryBtn) {
      primaryBtn.style.display = 'none'
      primaryActionHandler = null
    }

    modal.classList.add('active')
  }

  function closeModal() {
    const modal = getModal()
    if (!modal) return
    modal.classList.remove('active')
    const body = getBody(modal)
    if (body) body.innerHTML = ''
    const subtitleEl = modal.querySelector('[data-modal-subtitle]')
    if (subtitleEl) subtitleEl.textContent = ''
    const primaryBtn = modal.querySelector('[data-action="primary-modal"]')
    if (primaryBtn) primaryBtn.style.display = ''
    primaryActionHandler = null
  }

  window.closeRecommendationsModal = closeModal

  window.showBuyerRecommendationsModal = function ({ cropName, quantity, price, recommendations, showPrimaryCTA = true } = {}) {
    const subtitleParts = []
    if (cropName) subtitleParts.push(cropName)
    if (quantity && (quantity.amount || quantity.unit)) subtitleParts.push(formatQuantity(quantity))
    if (price && (price.amount || price.unit)) subtitleParts.push(`Target ${formatPrice(price)}`)

    const primary = showPrimaryCTA
      ? {
          label: 'Go to My Crops',
          handler: () => {
            window.location.href = 'my-crops.html'
          },
        }
      : null

    openModal({
      title: 'Recommended Buyers',
      subtitle: subtitleParts.join(' • '),
      recommendations: Array.isArray(recommendations) ? recommendations : [],
      emptyMessage: 'No buyers matched yet. We will keep looking and notify you soon.',
      primary,
    })
  }
})()
