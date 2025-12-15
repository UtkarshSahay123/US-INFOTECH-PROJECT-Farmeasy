// Initialize dashboard on page load
document.addEventListener("DOMContentLoaded", async () => {
  await displayCropsOverview()
  await displayMarketOpportunities()
  await displayFarmDetails()
  drawForecastChart()
})

// Display crops overview on dashboard
async function displayCropsOverview() {
  const cropsGrid = document.getElementById("crops-grid")
  const crops = await (typeof loadCropsData === 'function' ? loadCropsData() : [])

  cropsGrid.innerHTML = ""

  crops.forEach((crop) => {
    const cropCard = document.createElement("div")
    cropCard.className = "crop-card"
    cropCard.innerHTML = `
            <div class="crop-icon">${crop.icon}</div>
            <h3 class="crop-name">${crop.name}</h3>
            <span class="crop-status ${getStatusClass(crop.status)}">${crop.status}</span>
            <p class="crop-info">Planted: ${crop.acreage} Acres</p>
            <p class="crop-info">Your Price: ${formatCurrency(crop.yourPrice)}/unit</p>
            <p class="crop-info">Market Price: ${formatCurrency(crop.marketPrice)}/unit</p>
            <div class="crop-actions">
                <button class="edit-btn" onclick="editCrop(${crop.id})">Edit</button>
                <button class="delete-btn" onclick="deleteCrop(${crop.id})">Delete</button>
            </div>
        `
    cropsGrid.appendChild(cropCard)
  })
}

// Display market opportunities
async function displayMarketOpportunities() {
  const marketGrid = document.getElementById("market-grid")

  marketGrid.innerHTML = ""
  let opportunities = []
  try {
    opportunities = await apiGet('/api/market/opportunities')
  } catch (_) {
    opportunities = []
  }

  opportunities.forEach((opportunity) => {
    const marketCard = document.createElement("div")
    marketCard.className = "market-card"
    marketCard.innerHTML = `
            <div class="market-icon">${opportunity.icon}</div>
            <h3 class="market-buyer">${opportunity.buyer}</h3>
            <p class="market-crop">Buying ${opportunity.crop} at</p>
            <p class="market-price">${formatCurrency(opportunity.price)}/bushel</p>
            <p class="market-distance">${opportunity.distance} miles away</p>
        `
    marketGrid.appendChild(marketCard)
  })
}

// Display farm details
function displayFarmDetails() {
  const farmDetailsDiv = document.getElementById("farm-details")
  const farmDetails = loadFarmDetails()

  farmDetailsDiv.innerHTML = `
        <div class="detail-item">
            <p class="detail-label">Farm Name</p>
            <p class="detail-value">${farmDetails.name}</p>
        </div>
        <div class="detail-item">
            <p class="detail-label">Location</p>
            <p class="detail-value">${farmDetails.location}</p>
        </div>
        <div class="detail-item">
            <p class="detail-label">Total Acreage</p>
            <p class="detail-value">${farmDetails.acreage} Acres</p>
        </div>
        <div class="detail-item">
            <p class="detail-label">Primary Contact</p>
            <p class="detail-value">${farmDetails.contact}</p>
        </div>
    `
}

// Draw price forecast chart
function drawForecastChart() {
  const canvas = document.getElementById("forecast-chart")
  if (!canvas) return

  const ctx = canvas.getContext("2d")
  const wheatData = [
    { day: 1, price: 120 },
    { day: 10, price: 130 },
    { day: 20, price: 140 },
    { day: 30, price: 150 },
    { day: 40, price: 160 },
  ]

  // Set canvas size
  canvas.width = canvas.offsetWidth
  canvas.height = 300

  const padding = 40
  const width = canvas.width - padding * 2
  const height = canvas.height - padding * 2

  // Find min and max prices
  const prices = wheatData.map((d) => d.price)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const priceRange = maxPrice - minPrice

  // Draw background
  ctx.fillStyle = "#f8f9fa"
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  // Draw grid lines
  ctx.strokeStyle = "#ecf0f1"
  ctx.lineWidth = 1
  for (let i = 0; i <= 5; i++) {
    const y = padding + (height / 5) * i
    ctx.beginPath()
    ctx.moveTo(padding, y)
    ctx.lineTo(canvas.width - padding, y)
    ctx.stroke()
  }

  // Draw axes
  ctx.strokeStyle = "#2c3e50"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(padding, padding)
  ctx.lineTo(padding, canvas.height - padding)
  ctx.lineTo(canvas.width - padding, canvas.height - padding)
  ctx.stroke()

  // Draw price line
  ctx.strokeStyle = "#2ecc71"
  ctx.lineWidth = 3
  ctx.beginPath()

  wheatData.forEach((data, index) => {
    const x = padding + (width / (wheatData.length - 1)) * index
    const y = canvas.height - padding - ((data.price - minPrice) / priceRange) * height

    if (index === 0) {
      ctx.moveTo(x, y)
    } else {
      ctx.lineTo(x, y)
    }
  })

  ctx.stroke()

  // Draw points
  ctx.fillStyle = "#2ecc71"
  wheatData.forEach((data, index) => {
    const x = padding + (width / (wheatData.length - 1)) * index
    const y = canvas.height - padding - ((data.price - minPrice) / priceRange) * height

    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fill()
  })

  // Draw labels
  ctx.fillStyle = "#2c3e50"
  ctx.font = "12px sans-serif"
  ctx.textAlign = "center"

  // X-axis labels
  for (let i = 0; i < wheatData.length; i += 5) {
    const x = padding + (width / (wheatData.length - 1)) * i
    ctx.fillText(`Day ${wheatData[i].day}`, x, canvas.height - padding + 20)
  }

  // Y-axis labels
  ctx.textAlign = "right"
  for (let i = 0; i <= 5; i++) {
    const price = minPrice + (priceRange / 5) * i
    const y = canvas.height - padding - (height / 5) * i
    ctx.fillText(formatCurrency(price), padding - 10, y + 4)
  }
}

// Open add crop modal
function openAddCropModal() {
  const modal = document.getElementById("add-crop-modal")
  modal.classList.add("active")
}

// Close add crop modal
function closeAddCropModal() {
  const modal = document.getElementById("add-crop-modal")
  modal.classList.remove("active")
  document.getElementById("add-crop-form").reset()
}

// Add new crop
async function addCrop(event) {
  event.preventDefault()

  const name = document.getElementById("crop-name").value
  const acreage = Number.parseFloat(document.getElementById("crop-acreage").value)
  const status = document.getElementById("crop-status").value
  const price = Number.parseFloat(document.getElementById("crop-price").value)

  const form = document.getElementById("add-crop-form")
  const editId = form?.dataset?.editId
  try {
    if (editId) {
      await apiPut(`/api/crops/${editId}`, { name, acreage, status, yourPrice: price, marketPrice: price + Math.random() * 0.5, icon: getIconForCrop(name) })
      form.dataset.editId = ''
      showNotification(`${name} updated successfully!`, 'success')
    } else {
      await apiPost('/api/crops', { name, acreage, status, yourPrice: price, marketPrice: price + Math.random() * 0.5, icon: getIconForCrop(name) })
      showNotification(`${name} added successfully!`, 'success')
    }
  } catch (e) {
    console.error(e)
    showNotification('Failed to save crop', 'error')
  }

  closeAddCropModal()
  await displayCropsOverview()
}

// Edit crop
function editCrop(cropId) {
  const crops = JSON.parse(localStorage.getItem('crops') || '[]')
  const crop = crops.find((c) => Number(c.id) === Number(cropId))

  if (crop) {
    document.getElementById("crop-name").value = crop.name
    document.getElementById("crop-acreage").value = crop.acreage
    document.getElementById("crop-status").value = crop.status
    document.getElementById("crop-price").value = crop.yourPrice

    openAddCropModal()

    // Store the crop ID for update
    document.getElementById("add-crop-form").dataset.editId = cropId
  }
}

// Delete crop
function deleteCrop(cropId) {
  if (confirm("Are you sure you want to delete this crop?")) {
    apiDelete(`/api/crops/${cropId}`)
      .then(() => displayCropsOverview())
      .then(() => showNotification("Crop deleted successfully!", "success"))
      .catch(() => showNotification("Failed to delete crop", "error"))
  }
}

// Get icon for crop
function getIconForCrop(cropName) {
  const icons = {
    Wheat: "🌾",
    Corn: "🌽",
    Soybeans: "🫘",
    Rice: "🍚",
    Barley: "🌾",
    Oats: "🌾",
  }
  return icons[cropName] || "🌱"
}

// Close modal when clicking outside
document.addEventListener("click", (event) => {
  const modal = document.getElementById("add-crop-modal")
  if (event.target === modal) {
    closeAddCropModal()
  }
})

// Helpers expected from utils.js: getStatusClass, formatCurrency, api helpers, etc.
