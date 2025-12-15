const mongoose = require('mongoose')

const OrderSchema = new mongoose.Schema({
  buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  cropType: { type: String, required: true },
  quantityAmount: { type: Number, required: true, min: 0 },
  quantityUnit: { type: String, enum: ['kg', 'ton'], default: 'kg' },
  priceAmount: { type: Number, required: true, min: 0 },
  // Store normalized unit in DB for consistency (similar to Crop model)
  priceUnit: { type: String, enum: ['rupees/kg', 'rupees/ton'], default: 'rupees/kg' },
  status: { type: String, enum: ['Pending', 'Processing', 'Fulfilled', 'Cancelled'], default: 'Pending' },
}, { timestamps: true })

module.exports = mongoose.model('Order', OrderSchema)
