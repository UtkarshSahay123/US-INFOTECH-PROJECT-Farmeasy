// Declare mock variables
const mockMarketOpportunities = [
  { icon: "🌾", buyer: "John Doe", crop: "Wheat", price: 8.75, distance: 10 },
  { icon: "🌽", buyer: "Jane Smith", crop: "Corn", price: 7.5, distance: 15 },
]

const mockHistoricalData = {
  Wheat: [
    { year: 2018, avgPrice: 8.5 },
    { year: 2019, avgPrice: 8.75 },
    { year: 2020, avgPrice: 9.0 },
    { year: 2021, avgPrice: 9.25 },
    { year: 2022, avgPrice: 9.5 },
  ],
  Corn: [
    { year: 2018, avgPrice: 7.25 },
    { year: 2019, avgPrice: 7.5 },
    { year: 2020, avgPrice: 7.75 },
    { year: 2021, avgPrice: 8.0 },
    { year: 2022, avgPrice: 8.25 },
  ],
  Soybean: [
    { year: 2018, avgPrice: 12.5 },
    { year: 2019, avgPrice: 12.75 },
    { year: 2020, avgPrice: 13.0 },
    { year: 2021, avgPrice: 13.25 },
    { year: 2022, avgPrice: 13.5 },
  ],
}

// Declare formatCurrency function
function formatCurrency(price) {
  return `$${price.toFixed(2)}`
}

// Declare loadCropsData function
function loadCropsData() {
  return [{ name: "Wheat" }, { name: "Corn" }, { name: "Soybean" }]
}

// Initialize Market Trends page
document.addEventListener("DOMContentLoaded", () => {
  displayMarketStats()
  displayBuyers()
  populateTrendFilter()
  drawTrendChart("Wheat")
})

// Display market statistics
function displayMarketStats() {
  const marketStats = document.getElementById("market-stats")

  const stats = [
    { label: "Average Wheat Price", value: formatCurrency(8.75) },
    { label: "Average Corn Price", value: formatCurrency(7.5) },
    { label: "Average Soybean Price", value: formatCurrency(12.75) },
    { label: "Active Buyers", value: mockMarketOpportunities.length },
  ]

  marketStats.innerHTML = ""

  stats.forEach((stat) => {
    const statCard = document.createElement("div")
    statCard.className = "stat-card"
    statCard.innerHTML = `
            <p class="stat-value">${stat.value}</p>
            <p class="stat-label">${stat.label}</p>
        `
    marketStats.appendChild(statCard)
  })
}

// Display active buyers
function displayBuyers() {
  const buyersGrid = document.getElementById("buyers-grid")

  buyersGrid.innerHTML = ""

  mockMarketOpportunities.forEach((buyer) => {
    const buyerCard = document.createElement("div")
    buyerCard.className = "buyer-card"
    buyerCard.innerHTML = `
            <div class="buyer-icon">${buyer.icon}</div>
            <h3 class="buyer-name">${buyer.buyer}</h3>
            <p class="buyer-crop">Buying ${buyer.crop}</p>
            <p class="buyer-price">${formatCurrency(buyer.price)}/bushel</p>
            <p class="buyer-distance">${buyer.distance} miles away</p>
        `
    buyersGrid.appendChild(buyerCard)
  })
}

// Populate trend filter dropdown
function populateTrendFilter() {
  const filter = document.getElementById("trend-crop-filter")
  const crops = loadCropsData()

  crops.forEach((crop) => {
    const option = document.createElement("option")
    option.value = crop.name
    option.textContent = crop.name
    filter.appendChild(option)
  })

  if (crops.length > 0) {
    filter.value = crops[0].name
  }
}

// Update trend chart based on selected crop
function updateTrendChart() {
  const selectedCrop = document.getElementById("trend-crop-filter").value
  drawTrendChart(selectedCrop)
}

// Draw trend chart
function drawTrendChart(cropName) {
  const canvas = document.getElementById("trend-chart")
  if (!canvas) return

  const historicalData = mockHistoricalData[cropName] || mockHistoricalData["Wheat"]

  const ctx = canvas.getContext("2d")
  canvas.width = canvas.offsetWidth
  canvas.height = 300

  const padding = 40
  const width = canvas.width - padding * 2
  const height = canvas.height - padding * 2

  // Find min and max prices
  const prices = historicalData.map((d) => d.avgPrice)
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
  ctx.strokeStyle = "#3498db"
  ctx.lineWidth = 3
  ctx.beginPath()

  historicalData.forEach((data, index) => {
    const x = padding + (width / (historicalData.length - 1)) * index
    const y = canvas.height - padding - ((data.avgPrice - minPrice) / priceRange) * height

    if (index === 0) {
      ctx.moveTo(x, y)
    } else {
      ctx.lineTo(x, y)
    }
  })

  ctx.stroke()

  // Draw points
  ctx.fillStyle = "#3498db"
  historicalData.forEach((data, index) => {
    const x = padding + (width / (historicalData.length - 1)) * index
    const y = canvas.height - padding - ((data.avgPrice - minPrice) / priceRange) * height

    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fill()
  })

  // Draw labels
  ctx.fillStyle = "#2c3e50"
  ctx.font = "12px sans-serif"
  ctx.textAlign = "center"

  // X-axis labels
  historicalData.forEach((data, index) => {
    const x = padding + (width / (historicalData.length - 1)) * index
    ctx.fillText(data.year, x, canvas.height - padding + 20)
  })

  // Y-axis labels
  ctx.textAlign = "right"
  for (let i = 0; i <= 5; i++) {
    const price = minPrice + (priceRange / 5) * i
    const y = canvas.height - padding - (height / 5) * i
    ctx.fillText(formatCurrency(price), padding - 10, y + 4)
  }
}
