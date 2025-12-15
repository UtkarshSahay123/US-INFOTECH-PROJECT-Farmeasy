// My Crops page logic: list crops and surface AI matches

function formatINR(price) {
  const value = Number(price)
  if (!Number.isFinite(value)) return '₹0.00'
  return `₹${value.toFixed(2)}`
}

function normalizePriceUnit(unit) {
  if (!unit) return ''
  return unit === 'rupees/ton' ? 'Rs./ton' : unit === 'rupees/kg' ? 'Rs./kg' : unit
}

let cachedCrops = []

document.addEventListener('DOMContentLoaded', async () => {
  setupCropModals()
  await renderCropsTable()
})

async function renderCropsTable() {
  const tbody = document.getElementById('crops-table-body')
  if (!tbody) return
  tbody.innerHTML = ''
  let crops = []
  try { crops = await loadCropsData() } catch (_) { crops = [] }
  cachedCrops = Array.isArray(crops) ? crops : []

  cachedCrops.forEach(crop => {
    const tr = document.createElement('tr')
    const qty = crop.quantity ? `${crop.quantity} ${crop.quantityUnit || ''}`.trim() : '-'
    const expectedUnit = normalizePriceUnit(crop.priceUnit)
    const expected = crop.yourPrice ? `${formatINR(crop.yourPrice)}${expectedUnit ? ` (${expectedUnit})` : ''}` : '-'
    const market = crop.marketPrice ? formatINR(crop.marketPrice) : '-'
    const predicted = '-'
    const cropId = crop._id || crop.id
    tr.innerHTML = `
      <td>${crop.name}</td>
      <td>${qty}</td>
      <td>${crop.status || '-'}</td>
      <td>${expected}</td>
      <td>${market}</td>
      <td>${predicted}</td>
      <td>
        <button class="btn btn-secondary" onclick="startEditCrop('${cropId}')">Edit</button>
        <button class="btn btn-secondary" onclick="viewMatches('${cropId}')">View Matches</button>
        <button class="btn btn-danger" onclick="removeCrop('${cropId}')">Delete</button>
      </td>
    `
    tbody.appendChild(tr)
  })
}

async function viewMatches(id) {
  if (!id) return
  try {
    const data = await apiGet(`/api/crops/${id}/recommendations`)
    const crop = cachedCrops.find((c) => String(c._id || c.id) === String(id)) || {}
    if (typeof showBuyerRecommendationsModal === 'function') {
      showBuyerRecommendationsModal({
        cropName: crop.name,
        quantity: { amount: crop.quantity || crop.acreage, unit: crop.quantityUnit || 'kg' },
        price: { amount: crop.yourPrice, unit: normalizePriceUnit(crop.priceUnit) },
        recommendations: data?.recommendations || [],
        showPrimaryCTA: false,
      })
    }
  } catch (e) {
    alert('Failed to load recommendations for this crop.')
  }
}

async function removeCrop(id) {
  if (!confirm('Delete this crop?')) return
  try {
    await apiDelete(`/api/crops/${id}`)
    await renderCropsTable()
  } catch (e) {
    alert('Failed to delete crop')
  }
}

let modalsInitialized = false

function setupCropModals() {
  if (modalsInitialized) return
  modalsInitialized = true
  document.addEventListener('click', handleModalBackdropClick)
}

function handleModalBackdropClick(event) {
  const target = event.target
  if (!(target instanceof HTMLElement)) return
  if (!target.classList.contains('modal')) return
  if (target.id === 'add-crop-modal') {
    closeAddCropModal()
  } else if (target.id === 'edit-crop-modal') {
    closeEditCropModal()
  }
}

function openAddCropModal() {
  const modal = toggleModal('add-crop-modal', true)
  if (modal) focusFirstField(modal)
}

function closeAddCropModal() {
  const form = document.getElementById('add-crop-form')
  form?.reset()
  toggleModal('add-crop-modal', false)
}

function startEditCrop(id) {
  if (!id) return
  const crop = cachedCrops.find((c) => String(c._id || c.id) === String(id))
  if (!crop) {
    notify('Unable to locate that crop for editing.', 'error')
    return
  }
  document.getElementById('edit-crop-id').value = id
  document.getElementById('edit-crop-name').value = crop.name || ''
  document.getElementById('edit-crop-acreage').value = crop.acreage ?? crop.quantity ?? ''
  document.getElementById('edit-crop-status').value = crop.status || 'Planted'
  document.getElementById('edit-crop-price').value = crop.yourPrice ?? crop.marketPrice ?? ''
  openEditCropModal()
}

function openEditCropModal() {
  const modal = toggleModal('edit-crop-modal', true)
  if (modal) focusFirstField(modal)
}

function closeEditCropModal() {
  const form = document.getElementById('edit-crop-form')
  form?.reset()
  const hiddenId = document.getElementById('edit-crop-id')
  if (hiddenId) hiddenId.value = ''
  toggleModal('edit-crop-modal', false)
}

async function addCrop(event) {
  event.preventDefault()
  const values = getCropFormValues('add')
  if (!values) return
  const submitBtn = event.submitter || event.target.querySelector('[type="submit"]')
  setButtonLoading(submitBtn, true)
  try {
    const payload = buildCropPayload(values)
    await apiPost('/api/crops', payload)
    notify(`${values.name} added successfully!`, 'success')
    closeAddCropModal()
    await renderCropsTable()
  } catch (error) {
    console.error(error)
    notify('Failed to add crop. Please try again.', 'error')
  } finally {
    setButtonLoading(submitBtn, false)
  }
}

async function updateCrop(event) {
  event.preventDefault()
  const cropId = document.getElementById('edit-crop-id')?.value
  if (!cropId) {
    notify('Missing crop identifier. Please select a crop again.', 'error')
    return
  }
  const values = getCropFormValues('edit')
  if (!values) return
  const submitBtn = event.submitter || event.target.querySelector('[type="submit"]')
  setButtonLoading(submitBtn, true)
  try {
    const payload = buildCropPayload(values)
    await apiPut(`/api/crops/${cropId}`, payload)
    notify(`${values.name} updated successfully!`, 'success')
    closeEditCropModal()
    await renderCropsTable()
  } catch (error) {
    console.error(error)
    notify('Failed to update crop. Please try again.', 'error')
  } finally {
    setButtonLoading(submitBtn, false)
  }
}

function getCropFormValues(mode = 'add') {
  const prefix = mode === 'edit' ? 'edit-' : ''
  const name = (document.getElementById(`${prefix}crop-name`)?.value || '').trim()
  const acreageValue = document.getElementById(`${prefix}crop-acreage`)?.value
  const status = document.getElementById(`${prefix}crop-status`)?.value || 'Planted'
  const priceValue = document.getElementById(`${prefix}crop-price`)?.value
  const acreage = Number.parseFloat(acreageValue)
  const price = Number.parseFloat(priceValue)

  if (!name) {
    notify('Please provide a crop name.', 'error')
    return null
  }
  if (!isPositiveNumber(acreage)) {
    notify('Enter a valid acreage value greater than zero.', 'error')
    return null
  }
  if (!isPositiveNumber(price)) {
    notify('Enter a valid selling price.', 'error')
    return null
  }

  return { name, acreage, status, price }
}

function buildCropPayload(values) {
  const marketPrice = deriveMarketPrice(values.price)
  return {
    name: values.name,
    acreage: values.acreage,
    quantity: values.acreage,
    quantityUnit: 'acres',
    status: values.status,
    yourPrice: values.price,
    marketPrice,
    priceUnit: 'rupees/kg',
    icon: getIconForCrop(values.name),
  }
}

function deriveMarketPrice(basePrice) {
  if (!Number.isFinite(basePrice)) return null
  const premium = Math.max(0.05 * basePrice, 1)
  return Number((basePrice + premium).toFixed(2))
}

function getIconForCrop(cropName = '') {
  const lookup = {
    Wheat: '🌾',
    Corn: '🌽',
    Soybeans: '🫘',
    Rice: '🍚',
    Barley: '🌾',
    Oats: '🌾',
    Cotton: '🧵',
    Sugarcane: '🍬',
  }
  const normalized = cropName.trim()
  return lookup[normalized] || '🌱'
}

function toggleModal(modalId, shouldShow) {
  const modal = document.getElementById(modalId)
  if (!modal) return null
  if (shouldShow) {
    modal.classList.add('active')
    modal.setAttribute('aria-hidden', 'false')
  } else {
    modal.classList.remove('active')
    modal.setAttribute('aria-hidden', 'true')
  }
  return modal
}

function focusFirstField(modal) {
  if (!modal) return
  const firstField = modal.querySelector('input, select, textarea, button')
  firstField?.focus()
}

function setButtonLoading(button, isLoading) {
  if (!button) return
  if (isLoading) {
    button.dataset.originalText = button.dataset.originalText || button.textContent
    button.disabled = true
    button.textContent = 'Saving...'
  } else {
    button.disabled = false
    if (button.dataset.originalText) {
      button.textContent = button.dataset.originalText
      delete button.dataset.originalText
    }
  }
}

function notify(message, type = 'info') {
  if (typeof showNotification === 'function') {
    showNotification(message, type)
  } else {
    alert(message)
  }
}

function isPositiveNumber(value) {
  return Number.isFinite(value) && value > 0
}
