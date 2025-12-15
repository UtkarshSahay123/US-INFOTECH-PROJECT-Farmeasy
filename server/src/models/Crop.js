const mongoose = require('mongoose')

const CropSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  name: { type: String, required: true },
  // Legacy field, not strictly used for queued goods
  acreage: { type: Number, default: 0 },
  status: { type: String, default: 'Planted' },
  // Expected price numeric value
  yourPrice: { type: Number, default: 0 },
  marketPrice: { type: Number, default: 0 },
  icon: { type: String, default: '🌱' },
  // New fields for queued goods
  quantity: { type: Number, default: 0 },
  quantityUnit: { type: String, enum: ['kg', 'ton'], default: 'kg' },
  priceUnit: { type: String, enum: ['rupees/kg', 'rupees/ton'], default: 'rupees/kg' },
}, { timestamps: true })

module.exports = mongoose.model('Crop', CropSchema)
