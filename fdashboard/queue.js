// Queue Goods modal logic for farmer dashboard

function openQueueModal() {
  document.getElementById('queue-modal')?.classList.add('active')
}

function closeQueueModal() {
  document.getElementById('queue-modal')?.classList.remove('active')
  const form = document.getElementById('queue-form')
  if (form) form.reset()
  const err = document.getElementById('queue-error')
  if (err) { err.textContent=''; err.classList.remove('show') }
}

function getIconForCrop(name) {
  const map = { Wheat: '🌾', Corn: '🌽', Rice: '🍚', Soybeans: '🫘' }
  return map[name] || '🌱'
}

// Submit handler
document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('queue-form')
  if (!form) return
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const errorDiv = document.getElementById('queue-error')
    const name = document.getElementById('q-crop-name').value.trim()
    const amount = Number(document.getElementById('q-amount').value)
    const amountUnit = document.getElementById('q-amount-unit').value
    const price = Number(document.getElementById('q-price').value)
    const priceUnit = document.getElementById('q-price-unit').value

    if (!name || !amount || !price) {
      if (errorDiv) { errorDiv.textContent = 'Please fill all fields'; errorDiv.classList.add('show') }
      return
    }

    try {
      const payload = {
        name,
        status: 'Harvest Ready',
        quantity: amount,
        quantityUnit: amountUnit,
        yourPrice: price,
        priceUnit: priceUnit,
        icon: getIconForCrop(name)
      }
      const response = await apiPost('/api/crops', payload)
      try {
        await loadCropsData()
        if (typeof displayCropsOverview === 'function') {
          await displayCropsOverview()
        }
      } catch (_) {}
      closeQueueModal()

      if (typeof showBuyerRecommendationsModal === 'function') {
        showBuyerRecommendationsModal({
          cropName: response?.name || name,
          quantity: { amount, unit: amountUnit },
          price: { amount: price, unit: priceUnit === 'rupees/ton' ? 'Rs./ton' : priceUnit === 'rupees/kg' ? 'Rs./kg' : priceUnit },
          recommendations: response?.recommendations || [],
        })
      } else if (typeof showNotification === 'function') {
        showNotification(`${name} registered successfully!`, 'success')
      }
    } catch (e) {
      if (errorDiv) { errorDiv.textContent = 'Failed to register goods'; errorDiv.classList.add('show') }
    }
  })
})
