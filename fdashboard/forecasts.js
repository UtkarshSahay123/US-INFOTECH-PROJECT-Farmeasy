const API_BASE = window.FARMEASY_API_URL || "http://127.0.0.1:5000"

const elements = {
  cropSelect: document.getElementById("crop-select"),
  form: document.getElementById("forecast-form"),
  stateSelect: document.getElementById("state-select"),
  districtSelect: document.getElementById("district-select"),
  seasonSelect: document.getElementById("season-select"),
  areaInput: document.getElementById("area-input"),
  costInput: document.getElementById("cost-input"),
  rainfallInput: document.getElementById("rainfall-input"),
  pincodeInput: document.getElementById("pincode-input"),
  soilInput: document.getElementById("soil-input"),
  soilButton: document.getElementById("soil-analyze-btn"),
  soilPreview: document.getElementById("soil-preview"),
  soilPlaceholder: document.getElementById("soil-preview-placeholder"),
  soilResult: document.getElementById("soil-result-text"),
  soilChip: document.getElementById("soil-chip"),
  soilAdvice: document.getElementById("soil-advice-text"),
  status: document.getElementById("forecast-status"),
  prefillBtn: document.getElementById("prefill-demo"),
  chartCanvas: document.getElementById("price-forecast-chart"),
  forecastTitle: document.getElementById("forecast-title"),
  priceSource: document.getElementById("price-source"),
  metricYield: document.getElementById("metric-yield"),
  metricPrice: document.getElementById("metric-price"),
  metricProfit: document.getElementById("metric-profit"),
  verdictText: document.getElementById("verdict-text"),
  adviceText: document.getElementById("advice-text"),
  alternativesText: document.getElementById("alternatives-text"),
  weatherTitle: document.getElementById("weather-title"),
  weatherGrid: document.getElementById("weather-grid"),
  historicalBody: document.getElementById("historical-table-body"),
}

const cropIcons = {
  wheat: "🌾",
  rice: "🍚",
  corn: "🌽",
  maize: "🌽",
  cotton: "🧵",
  sugarcane: "🥤",
  soybean: "🫘",
  soybeans: "🫘",
  barley: "🌿",
  coffee: "☕",
  tea: "🍵",
  potato: "🥔",
  onion: "🧅",
}

let metadata = { crops: [], states: [], seasons: [] }
let selectedCrop = null
let detectedSoilType = null
let soilSampleFile = null

const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})

const numberFormatter = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 2,
})

document.addEventListener("DOMContentLoaded", () => {
  initForecastPage()
})

async function initForecastPage() {
  setStatus("Loading FarmEasy intelligence...", "info")
  try {
    await loadMetadata()
    registerEventHandlers()
    setStatus("Metadata loaded. Share your farm context to run a forecast.", "success")
  } catch (error) {
    console.error(error)
    setStatus("Unable to load FarmEasy services. Check API availability and retry.", "error")
  }
}

async function loadMetadata() {
  const response = await fetch(`${API_BASE}/api/metadata`)
  if (!response.ok) {
    throw new Error("Metadata request failed")
  }
  metadata = await response.json()
  populateCropSelector(metadata.crops)
  populateStates(metadata.states)
  populateSeasons(metadata.seasons)
  elements.areaInput.value = 1
  elements.costInput.value = 15000
  elements.rainfallInput.value = 100
}

function populateCropSelector(crops) {
  const select = elements.cropSelect
  select.innerHTML = '<option value="">Select crop</option>'
  crops.forEach((crop) => {
    const opt = document.createElement("option")
    opt.value = crop
    opt.textContent = `${getCropIcon(crop)} ${crop}`
    select.appendChild(opt)
  })
  if (crops[0]) {
    select.value = crops[0]
    selectedCrop = crops[0]
  }
}

function getCropIcon(name) {
  if (!name) return "🌱"
  const key = name.toLowerCase()
  return cropIcons[key] || "🌱"
}

function populateStates(states) {
  const select = elements.stateSelect
  select.innerHTML = "<option value=\"\">Select state</option>"
  states.forEach((state) => {
    const opt = document.createElement("option")
    opt.value = state.name
    opt.textContent = state.name
    select.appendChild(opt)
  })
  if (states[0]) {
    select.value = states[0].name
    populateDistricts(states[0].name)
  }
}

function populateDistricts(stateName) {
  const select = elements.districtSelect
  select.innerHTML = "<option value=\"\">Select district</option>"
  if (!stateName) return
  const state = metadata.states.find((item) => item.name === stateName)
  state?.districts?.forEach((district) => {
    const opt = document.createElement("option")
    opt.value = district
    opt.textContent = district
    select.appendChild(opt)
  })
  if (state?.districts?.length) {
    select.value = state.districts[0]
  }
}

function populateSeasons(seasons) {
  const select = elements.seasonSelect
  select.innerHTML = "<option value=\"\">Select season</option>"
  seasons.forEach((season) => {
    const opt = document.createElement("option")
    opt.value = season
    opt.textContent = season
    select.appendChild(opt)
  })
  if (seasons.length) {
    select.value = seasons[0]
  }
}

function registerEventHandlers() {
  elements.stateSelect.addEventListener("change", (event) => {
    populateDistricts(event.target.value)
  })

  elements.cropSelect?.addEventListener("change", (event) => {
    selectedCrop = event.target.value || null
  })

  elements.prefillBtn?.addEventListener("click", () => {
    prefillDemoValues()
  })

  elements.soilInput?.addEventListener("change", handleSoilSelection)
  elements.soilButton?.addEventListener("click", analyzeSoilSample)

  elements.form.addEventListener("submit", async (event) => {
    event.preventDefault()
    const payload = gatherPayload()
    if (!payload) return
    try {
      toggleLoading(true)
      setStatus("Fetching live forecast...", "info")
      const result = await requestForecast(payload)
      hydrateForecast(result)
      setStatus("Forecast updated using FarmEasy models.", "success")
    } catch (error) {
      console.error(error)
      setStatus(error.message || "Unable to fetch forecast.", "error")
    } finally {
      toggleLoading(false)
    }
  })
}

function gatherPayload() {
  if (!selectedCrop) {
    setStatus("Select a crop before running the forecast.", "warning")
    return null
  }
  const state = elements.stateSelect.value
  const district = (elements.districtSelect.value || "").trim()
  const season = elements.seasonSelect.value
  const pincode = (elements.pincodeInput.value || "").trim()
  if (!state || !season) {
    setStatus("State and season are required.", "warning")
    return null
  }
  if (!district && !pincode) {
    setStatus("Provide either a district or a pincode to run the forecast.", "warning")
    return null
  }
  return {
    crop: selectedCrop,
    state,
    district: district || undefined,
    season,
    area: parseFloat(elements.areaInput.value) || 1,
    cost: parseFloat(elements.costInput.value) || 15000,
    rainfall: parseFloat(elements.rainfallInput.value) || 100,
    pincode: pincode || undefined,
    soil_type: detectedSoilType || undefined,
  }
}

function handleSoilSelection(event) {
  const [file] = event.target.files || []
  soilSampleFile = file || null
  detectedSoilType = null
  updateSoilChip({ label: "--" })
  if (!file) {
    resetSoilPreview("No sample uploaded.")
    if (elements.soilButton) {
      elements.soilButton.disabled = true
    }
    return
  }
  if (elements.soilPreview?.dataset?.url) {
    URL.revokeObjectURL(elements.soilPreview.dataset.url)
  }
  const previewUrl = URL.createObjectURL(file)
  if (elements.soilPreview) {
    elements.soilPreview.src = previewUrl
    elements.soilPreview.classList.remove("hidden")
    elements.soilPreview.dataset.url = previewUrl
  }
  elements.soilPlaceholder?.classList.add("hidden")
  if (elements.soilResult) {
    elements.soilResult.textContent = "Sample loaded. Click Analyze Sample."
  }
  if (elements.soilAdvice) {
    elements.soilAdvice.textContent = selectedCrop
      ? `We'll verify if this soil suits ${selectedCrop}.`
      : "Select a crop to receive compatibility advice."
  }
  if (elements.soilButton) {
    elements.soilButton.disabled = false
  }
}

async function analyzeSoilSample() {
  if (!soilSampleFile) {
    setStatus("Upload a soil sample before running analysis.", "warning")
    return
  }
  const originalLabel = elements.soilButton?.textContent || "Analyze Sample"
  if (elements.soilButton) {
    elements.soilButton.disabled = true
    elements.soilButton.textContent = "Analyzing..."
  }
  try {
    const result = await requestSoilAnalysis(soilSampleFile)
    detectedSoilType = result?.soil_type || null
    if (detectedSoilType) {
      updateSoilChip({ label: detectedSoilType, tone: "success" })
      elements.soilResult && (elements.soilResult.textContent = `Detected ${detectedSoilType}.`)
      setStatus(`Soil analysis complete: ${detectedSoilType}.`, "success")
    } else {
      updateSoilChip({ label: "Unknown", tone: "error" })
      elements.soilResult && (elements.soilResult.textContent = "Unable to detect soil type.")
      setStatus("Soil analysis did not return a soil type.", "warning")
    }
    const adviceText = result?.advice
      || (result?.suitable === false
        ? `This soil may not be ideal for ${result?.crop || "the selected crop"}.`
        : "Soil compatibility captured.")
    if (elements.soilAdvice) {
      elements.soilAdvice.textContent = adviceText
    }
  } catch (error) {
    console.error(error)
    detectedSoilType = null
    updateSoilChip({ label: "Error", tone: "error" })
    elements.soilResult && (elements.soilResult.textContent = "Analysis failed. Please retry.")
    setStatus(error.message || "Unable to analyze soil sample.", "error")
    if (elements.soilAdvice) {
      elements.soilAdvice.textContent = ""
    }
  } finally {
    if (elements.soilButton) {
      elements.soilButton.textContent = originalLabel
      elements.soilButton.disabled = !soilSampleFile
    }
  }
}

async function requestSoilAnalysis(file) {
  const formData = new FormData()
  formData.append("file", file, file.name)
  if (selectedCrop) {
    formData.append("crop", selectedCrop)
  }
  const response = await fetch(`${API_BASE}/api/soil`, {
    method: "POST",
    body: formData,
  })
  if (!response.ok) {
    let message = "Soil analysis failed"
    try {
      const data = await response.json()
      if (data?.error) message = data.error
    } catch (parseError) {
      // ignore
    }
    throw new Error(message)
  }
  return response.json()
}

function resetSoilPreview(message) {
  if (elements.soilPreview?.dataset?.url) {
    URL.revokeObjectURL(elements.soilPreview.dataset.url)
    delete elements.soilPreview.dataset.url
  }
  elements.soilPreview?.classList.add("hidden")
  elements.soilPlaceholder?.classList.remove("hidden")
  elements.soilResult && (elements.soilResult.textContent = message)
  if (elements.soilAdvice) {
    elements.soilAdvice.textContent = "Upload a soil sample to check compatibility."
  }
}

function updateSoilChip({ label, tone }) {
  if (!elements.soilChip) return
  elements.soilChip.textContent = label
  elements.soilChip.classList.remove("success", "error")
  if (tone) {
    elements.soilChip.classList.add(tone)
  }
}

async function requestForecast(payload) {
  const response = await fetch(`${API_BASE}/api/forecast`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    let message = "Forecast request failed"
    try {
      const error = await response.json()
      if (error?.error) message = error.error
    } catch (parseError) {
      // ignore
    }
    throw new Error(message)
  }
  return response.json()
}

function hydrateForecast(result) {
  elements.forecastTitle.textContent = `Price Forecast - ${result.crop}`
  elements.weatherTitle.textContent = `Weather Outlook - ${result.weather?.location || result.district || "Location"}`
  updateMetrics(result.metrics, result.feasible)
  renderPriceChart(result.priceSeries)
  renderWeather(result.weather)
  renderHistoricalTable(result.historical)
  updateInsights(result.verdict, result.advice, result.alternatives)
}

function updateMetrics(metrics = {}, feasible) {
  elements.metricYield.textContent = metrics.yieldTonnes ? `${numberFormatter.format(metrics.yieldTonnes)} T` : "--"
  elements.metricPrice.textContent = metrics.pricePerQuintal ? `${formatCurrency(metrics.pricePerQuintal)}` : "--"
  if (typeof metrics.netProfit === "number") {
    elements.metricProfit.textContent = formatCurrency(metrics.netProfit)
    elements.metricProfit.classList.toggle("positive", metrics.netProfit > 0)
    elements.metricProfit.classList.toggle("negative", metrics.netProfit < 0)
  } else {
    elements.metricProfit.textContent = "--"
    elements.metricProfit.classList.remove("positive", "negative")
  }
  elements.priceSource.textContent = metrics.priceSource
    ? `Pricing logic: ${metrics.priceSource}`
    : "Pricing logic: awaiting forecast."
  elements.metricYield.parentElement.classList.toggle("flagged", feasible === false)
}

function renderPriceChart(series = []) {
  const canvas = elements.chartCanvas
  if (!canvas) return
  const ctx = canvas.getContext("2d")
  const data = series.length ? series : [{ day: 1, price: 0 }]

  canvas.width = canvas.offsetWidth
  canvas.height = 320

  const padding = 40
  const width = canvas.width - padding * 2
  const height = canvas.height - padding * 2

  const prices = data.map((point) => point.price)
  let minPrice = Math.min(...prices)
  let maxPrice = Math.max(...prices)
  if (maxPrice === minPrice) {
    maxPrice += 1
    minPrice -= 1
  }
  const priceRange = maxPrice - minPrice || 1

  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = "#f8f9fa"
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.strokeStyle = "#ecf0f1"
  ctx.lineWidth = 1
  for (let i = 0; i <= 5; i += 1) {
    const y = padding + (height / 5) * i
    ctx.beginPath()
    ctx.moveTo(padding, y)
    ctx.lineTo(canvas.width - padding, y)
    ctx.stroke()
  }

  ctx.strokeStyle = "#2c3e50"
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(padding, padding)
  ctx.lineTo(padding, canvas.height - padding)
  ctx.lineTo(canvas.width - padding, canvas.height - padding)
  ctx.stroke()

  ctx.strokeStyle = "#2ecc71"
  ctx.lineWidth = 3
  ctx.beginPath()
  data.forEach((point, index) => {
    const x = padding + (width / (data.length - 1 || 1)) * index
    const y = canvas.height - padding - ((point.price - minPrice) / priceRange) * height
    if (index === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  })
  ctx.stroke()

  ctx.fillStyle = "#2ecc71"
  data.forEach((point, index) => {
    const x = padding + (width / (data.length - 1 || 1)) * index
    const y = canvas.height - padding - ((point.price - minPrice) / priceRange) * height
    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fill()
  })

  ctx.fillStyle = "#2c3e50"
  ctx.font = "12px sans-serif"
  ctx.textAlign = "center"
  const step = Math.max(1, Math.floor(data.length / 6))
  for (let i = 0; i < data.length; i += step) {
    const x = padding + (width / (data.length - 1 || 1)) * i
    ctx.fillText(`Day ${data[i].day}`, x, canvas.height - padding + 20)
  }

  ctx.textAlign = "right"
  for (let i = 0; i <= 5; i += 1) {
    const price = minPrice + (priceRange / 5) * i
    const y = canvas.height - padding - (height / 5) * i
    ctx.fillText(formatCurrency(price), padding - 10, y + 4)
  }
}

function renderWeather(weather = {}) {
  if (!elements.weatherGrid) return
  const cards = weather.forecast || []
  elements.weatherGrid.innerHTML = ""
  if (!cards.length) {
    elements.weatherGrid.innerHTML = "<p>No weather data available.</p>"
    return
  }
  cards.forEach((card) => {
    const node = document.createElement("div")
    node.className = "weather-card"
    node.innerHTML = `
      <p class="weather-month">${card.label}</p>
      <div class="weather-icon">${card.icon || "⛅"}</div>
      <p class="weather-temp">${card.avgTemp}°C</p>
      <p class="weather-humidity">Humidity: ${card.humidity}%</p>
      <p class="weather-rainfall">Rainfall: ${card.rainfall} mm</p>
    `
    elements.weatherGrid.appendChild(node)
  })
}

function renderHistoricalTable(rows = []) {
  const body = elements.historicalBody
  if (!body) return
  body.innerHTML = ""
  if (!rows.length) {
    body.innerHTML = "<tr><td colspan=5>No historical data available.</td></tr>"
    return
  }
  rows.forEach((row) => {
    const tr = document.createElement("tr")
    const trend = row.max >= row.min ? "📈" : "📉"
    tr.innerHTML = `
      <td>${row.year}</td>
      <td>${formatCurrency(row.avg)}</td>
      <td>${formatCurrency(row.min)}</td>
      <td>${formatCurrency(row.max)}</td>
      <td>${trend}</td>
    `
    body.appendChild(tr)
  })
}

function updateInsights(verdict, advice, alternatives = []) {
  elements.verdictText.textContent = verdict || "Awaiting forecast."
  elements.adviceText.textContent = advice || "Provide farm context to unlock agronomic advice."
  if (alternatives.length) {
    elements.alternativesText.textContent = `Suggested alternatives: ${alternatives.join(", ")}`
  } else {
    elements.alternativesText.textContent = ""
  }
}

function prefillDemoValues() {
  const states = metadata.states || []
  if (!states.length) return
  const demoState = states.find((state) => state.name.includes("Punjab")) || states[0]
  elements.stateSelect.value = demoState.name
  populateDistricts(demoState.name)
  if (demoState.districts?.length) {
    elements.districtSelect.value = demoState.districts[0]
  }
  const seasons = metadata.seasons || []
  const targetSeason = seasons.find((season) => season.toLowerCase().includes("rabi")) || seasons[0] || ""
  if (targetSeason) {
    elements.seasonSelect.value = targetSeason
  }
  elements.areaInput.value = 5
  elements.costInput.value = 60000
  elements.rainfallInput.value = 95
  elements.pincodeInput.value = "141001"
  resetSoilPreview("Soil analysis pending.")
  if (elements.soilInput) {
    elements.soilInput.value = ""
  }
  soilSampleFile = null
  detectedSoilType = null
  updateSoilChip({ label: "--" })
  if (elements.soilAdvice) {
    elements.soilAdvice.textContent = "Upload a soil sample to check compatibility."
  }
  setStatus("Demo values applied. Run the forecast to preview insights.", "info")
}

function setStatus(message, type = "info") {
  if (!elements.status) return
  elements.status.textContent = message
  elements.status.classList.remove("hidden", "info", "success", "error", "warning")
  elements.status.classList.add(type)
}

function toggleLoading(state) {
  const controls = elements.form.querySelectorAll("input, select, button")
  controls.forEach((control) => {
    control.disabled = state
  })
  elements.form.classList.toggle("is-loading", state)
}

function formatCurrency(value) {
  if (value === undefined || value === null || Number.isNaN(value)) return "--"
  return currencyFormatter.format(Number(value))
}
