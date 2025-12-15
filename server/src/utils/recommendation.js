const Crop = require('../models/Crop')
const Order = require('../models/Order')
const Setting = require('../models/Setting')
const User = require('../models/User')
const { stringSimilarity, numericCloseness } = require('./similarity')
const { locationMatch, toCoordinates } = require('./location')
const { getTravelMetrics } = require('./distance')

const MATCH_THRESHOLD = 0.7

function extractCoords(raw) {
  if (!raw) return null
  const lat = Number(raw.lat)
  const lon = Number(raw.lon)
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null
  return { lat, lon }
}

function isZeroCoordinate(coord) {
  if (!coord) return false
  const lat = Number(coord.lat)
  const lon = Number(coord.lon)
  return Number.isFinite(lat) && Number.isFinite(lon) && lat === 0 && lon === 0
}

function resolveCoords(coords, fallbackAddress) {
  if (coords && Number.isFinite(Number(coords.lat)) && Number.isFinite(Number(coords.lon)) && !isZeroCoordinate(coords)) {
    return { lat: Number(coords.lat), lon: Number(coords.lon) }
  }
  const parsed = toCoordinates(fallbackAddress)
  if (parsed && !isZeroCoordinate(parsed)) return parsed
  return null
}

function formatAddress(address) {
  const trimmed = (address || '').trim()
  if (!trimmed) return ''
  const coords = toCoordinates(trimmed)
  if (coords && !isZeroCoordinate(coords)) {
    return `${coords.lat},${coords.lon}`
  }
    if (/^0+(?:\.0+)?\s*,\s*0+(?:\.0+)?$/i.test(trimmed)) {
    return ''
  }
  return trimmed
}

function buildMapsLink({ originCoords, originAddress, destinationCoords, destinationAddress }) {
  const resolvedOrigin = resolveCoords(originCoords, originAddress)
  const resolvedDestination = resolveCoords(destinationCoords, destinationAddress)

  const origin = resolvedOrigin ? `${resolvedOrigin.lat},${resolvedOrigin.lon}` : formatAddress(originAddress)
  const destination = resolvedDestination
    ? `${resolvedDestination.lat},${resolvedDestination.lon}`
    : formatAddress(destinationAddress)

  if (!origin || !destination) return null
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}`
}

function normalizeQuantity(quantity, unit) {
  const qty = Number(quantity)
  if (!Number.isFinite(qty) || qty <= 0) return 0
  const normalizedUnit = (unit || 'kg').toLowerCase()
  if (normalizedUnit === 'ton' || normalizedUnit === 'tons' || normalizedUnit === 'tonne' || normalizedUnit === 'tonnes') {
    return qty * 1000
  }
  return qty
}

function normalizePrice(price, unit) {
  const value = Number(price)
  if (!Number.isFinite(value) || value <= 0) return 0
  const normalizedUnit = (unit || 'rupees/kg').toLowerCase()
  if (normalizedUnit === 'rupees/ton' || normalizedUnit === 'rs./ton' || normalizedUnit === 'rs/ton') {
    return value / 1000
  }
  return value
}

function toPlainId(id) {
  if (!id) return null
  if (typeof id === 'string') return id
  if (id.toHexString) return id.toHexString()
  if (id.toString) return id.toString()
  return String(id)
}

function computeCompositeScore({ cropMatch, quantityMatch, priceMatch, locationScore }) {
  // Tuned weights favour crop type but keep other dimensions meaningful.
  return (
    0.4 * cropMatch +
    0.25 * quantityMatch +
    0.2 * priceMatch +
    0.15 * locationScore
  )
}

async function loadSettingsByUserIds(userIds) {
  if (!userIds.length) return new Map()
  const settings = await Setting.find({ userId: { $in: userIds } }).lean()
  return new Map(settings.map((s) => [toPlainId(s.userId), s]))
}

async function recommendBuyersForCrop(cropInput, { limit = 5 } = {}) {
  if (!cropInput) return []
  const crop = cropInput.toObject ? cropInput.toObject({ virtuals: false }) : { ...cropInput }
  const cropOwnerId = toPlainId(crop.userId)
  const cropName = crop.name || ''
  const cropQuantity = normalizeQuantity(crop.quantity || crop.acreage, crop.quantityUnit)
  const cropPrice = normalizePrice(crop.yourPrice || crop.marketPrice, crop.priceUnit)

  const farmerSetting = cropOwnerId ? await Setting.findOne({ userId: cropOwnerId }).lean() : null
  const farmerLocation = farmerSetting?.farm?.location || farmerSetting?.profile?.location || ''
  const farmerCoords =
    extractCoords(farmerSetting?.farm?.coordinates) || extractCoords(farmerSetting?.profile?.coordinates) || null

  const orders = await Order.find({ status: { $in: ['Pending', 'Processing'] } }).sort({ createdAt: -1 }).lean()
  if (!orders.length) return []

  const buyerIds = [...new Set(orders.map((order) => toPlainId(order.buyerId)).filter(Boolean))]
  const buyers = await User.find({ _id: { $in: buyerIds } }).select('_id name email role').lean()
  const buyerMap = new Map(buyers.map((b) => [toPlainId(b._id), b]))
  const settingsMap = await loadSettingsByUserIds(buyerIds)

  const matchPromises = orders.map(async (order) => {
      const buyerId = toPlainId(order.buyerId)
      const buyer = buyerMap.get(buyerId)
      if (!buyer) return null

      const setting = settingsMap.get(buyerId)
      const buyerLocation = setting?.profile?.location || setting?.farm?.location || ''
      const buyerCoords =
        extractCoords(setting?.profile?.coordinates) || extractCoords(setting?.farm?.coordinates) || null

      const cropMatch = stringSimilarity(cropName, order.cropType)
      if (cropMatch < MATCH_THRESHOLD) return null
      const quantityMatch = numericCloseness(
        cropQuantity || normalizeQuantity(crop.acreage, 'kg'),
        normalizeQuantity(order.quantityAmount, order.quantityUnit)
      )
      const priceMatch = numericCloseness(
        cropPrice || normalizePrice(crop.marketPrice, crop.priceUnit),
        normalizePrice(order.priceAmount, order.priceUnit)
      )

      const { score: locationScore, distanceKm } = locationMatch(farmerLocation, buyerLocation, {
        coordA: farmerCoords,
        coordB: buyerCoords,
      })

      const composite = computeCompositeScore({ cropMatch, quantityMatch, priceMatch, locationScore })

      const mapsLink = buildMapsLink({
        originCoords: farmerCoords,
        originAddress: farmerLocation,
        destinationCoords: buyerCoords,
        destinationAddress: buyerLocation,
      })

      let travelDistanceKm = null
      let travelDurationMinutes = null
      try {
        const travel = await getTravelMetrics({ originCoords: farmerCoords, destinationCoords: buyerCoords })
        if (travel) {
          travelDistanceKm = Number.isFinite(travel.distanceKm) ? travel.distanceKm : null
          travelDurationMinutes = Number.isFinite(travel.durationMinutes) ? travel.durationMinutes : null
        }
      } catch (_) {}
      const fallbackDistance = Number.isFinite(distanceKm) ? distanceKm : null
      const resolvedDistance = Number.isFinite(travelDistanceKm) ? travelDistanceKm : fallbackDistance

      return {
        buyerId,
        buyerName: buyer.name,
        buyerEmail: buyer.email,
        buyerLocation,
        buyerCoordinates: buyerCoords,
        orderId: toPlainId(order._id),
        cropType: order.cropType,
        quantity: {
          amount: order.quantityAmount,
          unit: order.quantityUnit,
        },
        price: {
          amount: order.priceAmount,
          unit: order.priceUnit === 'rupees/ton' ? 'Rs./ton' : 'Rs./kg',
        },
        distanceKm: resolvedDistance,
        approxDistanceKm: fallbackDistance,
        travelDurationMinutes,
        cropMatch,
        quantityMatch,
        priceMatch,
        locationScore,
        score: composite,
        mapsLink,
      }
    })

  const matches = (await Promise.all(matchPromises)).filter(Boolean)
  matches.sort((a, b) => {
    const da = resolveDistanceForSort(a)
    const db = resolveDistanceForSort(b)
    if (da !== db) return da - db
    return b.score - a.score
  })

  return matches.slice(0, limit).map((item) => ({
    buyerId: item.buyerId,
    buyerName: item.buyerName,
    buyerEmail: item.buyerEmail,
    buyerLocation: item.buyerLocation,
    buyerCoordinates: item.buyerCoordinates,
    orderId: item.orderId,
    cropType: item.cropType,
    quantity: item.quantity,
    price: item.price,
    distanceKm:
      item.distanceKm !== null && item.distanceKm !== undefined
        ? Number(item.distanceKm.toFixed(1))
        : item.approxDistanceKm !== null && item.approxDistanceKm !== undefined
          ? Number(item.approxDistanceKm.toFixed(1))
          : null,
    travelDurationMinutes:
      item.travelDurationMinutes !== null && item.travelDurationMinutes !== undefined
        ? Number(item.travelDurationMinutes.toFixed(1))
        : null,
    score: Number(item.score.toFixed(3)),
    mapsLink: item.mapsLink || null,
    farmerCoordinates: farmerCoords,
  }))
}

async function recommendCropsForOrder(orderInput, { limit = 5 } = {}) {
  if (!orderInput) return []
  const order = orderInput.toObject ? orderInput.toObject({ virtuals: false }) : { ...orderInput }
  const buyerId = toPlainId(order.buyerId)
  const buyerSetting = buyerId ? await Setting.findOne({ userId: buyerId }).lean() : null
  const buyerLocation = buyerSetting?.profile?.location || buyerSetting?.farm?.location || ''
  const buyerCoords =
    extractCoords(buyerSetting?.profile?.coordinates) || extractCoords(buyerSetting?.farm?.coordinates) || null
  const orderQuantity = normalizeQuantity(order.quantityAmount, order.quantityUnit)
  const orderPrice = normalizePrice(order.priceAmount, order.priceUnit)
  const orderCrop = order.cropType || ''

  // Only recommend crops that belong to farmers and are recent
  const crops = await Crop.find({}).sort({ updatedAt: -1 }).lean()
  if (!crops.length) return []

  const farmerIds = [...new Set(crops.map((crop) => toPlainId(crop.userId)).filter(Boolean))]
  const farmers = await User.find({ _id: { $in: farmerIds } }).select('_id name email role').lean()
  const farmerMap = new Map(farmers.map((f) => [toPlainId(f._id), f]))
  const settingsMap = await loadSettingsByUserIds(farmerIds)

  const matchPromises = crops.map(async (crop) => {
      const farmerId = toPlainId(crop.userId)
      if (!farmerId || farmerId === buyerId) return null
      const farmer = farmerMap.get(farmerId)
      if (!farmer || farmer.role !== 'farmer') return null

      const setting = settingsMap.get(farmerId)
      const farmerLocation = setting?.farm?.location || setting?.profile?.location || ''
      const farmerCoords =
        extractCoords(setting?.farm?.coordinates) || extractCoords(setting?.profile?.coordinates) || null

      const cropMatch = stringSimilarity(orderCrop, crop.name)
      if (cropMatch < MATCH_THRESHOLD) return null

      const cropQuantity = normalizeQuantity(crop.quantity || crop.acreage, crop.quantityUnit)
      const cropPrice = normalizePrice(crop.yourPrice || crop.marketPrice, crop.priceUnit)

      const quantityMatch = numericCloseness(orderQuantity, cropQuantity)
      const priceMatch = numericCloseness(orderPrice, cropPrice)
      const { score: locationScore, distanceKm } = locationMatch(buyerLocation, farmerLocation, {
        coordA: buyerCoords,
        coordB: farmerCoords,
      })
      const composite = computeCompositeScore({ cropMatch, quantityMatch, priceMatch, locationScore })

      const mapsLink = buildMapsLink({
        originCoords: buyerCoords,
        originAddress: buyerLocation,
        destinationCoords: farmerCoords,
        destinationAddress: farmerLocation,
      })

      let travelDistanceKm = null
      let travelDurationMinutes = null
      try {
        const travel = await getTravelMetrics({ originCoords: buyerCoords, destinationCoords: farmerCoords })
        if (travel) {
          travelDistanceKm = Number.isFinite(travel.distanceKm) ? travel.distanceKm : null
          travelDurationMinutes = Number.isFinite(travel.durationMinutes) ? travel.durationMinutes : null
        }
      } catch (_) {}
      const fallbackDistance = Number.isFinite(distanceKm) ? distanceKm : null
      const resolvedDistance = Number.isFinite(travelDistanceKm) ? travelDistanceKm : fallbackDistance

      return {
        cropId: toPlainId(crop._id),
        cropName: crop.name,
        farmerId,
        farmerName: farmer.name,
        farmerEmail: farmer.email,
        farmerLocation,
        farmerCoordinates: farmerCoords,
        quantity: {
          amount: crop.quantity || crop.acreage || 0,
          unit: crop.quantityUnit || 'kg',
        },
        price: {
          amount: crop.yourPrice || crop.marketPrice || 0,
          unit: crop.priceUnit === 'rupees/ton' ? 'Rs./ton' : 'Rs./kg',
        },
        distanceKm: resolvedDistance,
        approxDistanceKm: fallbackDistance,
        travelDurationMinutes,
        cropMatch,
        quantityMatch,
        priceMatch,
        locationScore,
        score: composite,
        mapsLink,
      }
    })

  const matches = (await Promise.all(matchPromises)).filter(Boolean)
  matches.sort((a, b) => {
    const da = resolveDistanceForSort(a)
    const db = resolveDistanceForSort(b)
    if (da !== db) return da - db
    return b.score - a.score
  })

  return matches.slice(0, limit).map((item) => ({
    cropId: item.cropId,
    cropName: item.cropName,
    farmerId: item.farmerId,
    farmerName: item.farmerName,
    farmerEmail: item.farmerEmail,
    farmerLocation: item.farmerLocation,
    farmerCoordinates: item.farmerCoordinates,
    quantity: item.quantity,
    price: item.price,
    distanceKm:
      item.distanceKm !== null && item.distanceKm !== undefined
        ? Number(item.distanceKm.toFixed(1))
        : item.approxDistanceKm !== null && item.approxDistanceKm !== undefined
          ? Number(item.approxDistanceKm.toFixed(1))
          : null,
    travelDurationMinutes:
      item.travelDurationMinutes !== null && item.travelDurationMinutes !== undefined
        ? Number(item.travelDurationMinutes.toFixed(1))
        : null,
    score: Number(item.score.toFixed(3)),
    mapsLink: item.mapsLink || null,
    buyerCoordinates: buyerCoords,
  }))
}

function resolveDistanceForSort(item) {
  const primary = Number.isFinite(item.distanceKm) ? item.distanceKm : null
  if (primary !== null) return primary
  if (Number.isFinite(item.approxDistanceKm)) return item.approxDistanceKm
  return Number.POSITIVE_INFINITY
}

module.exports = {
  recommendBuyersForCrop,
  recommendCropsForOrder,
}
