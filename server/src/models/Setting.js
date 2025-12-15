const mongoose = require('mongoose')

const SettingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  farm: {
    name: { type: String, default: 'My Farm' },
    location: { type: String, default: '' },
    coordinates: {
      lat: { type: Number, default: null },
      lon: { type: Number, default: null },
    },
    acreage: { type: Number, default: 0 },
    contact: { type: String, default: '' },
  },
  profile: {
    email: { type: String, default: '' },
    phone: { type: String, default: '' },
    location: { type: String, default: '' },
    coordinates: {
      lat: { type: Number, default: null },
      lon: { type: Number, default: null },
    },
  },
  notifications: {
    priceChanges: { type: Boolean, default: true },
    weather: { type: Boolean, default: true },
    marketOpportunities: { type: Boolean, default: true },
    cropAlerts: { type: Boolean, default: true },
  }
}, { timestamps: true })

module.exports = mongoose.model('Setting', SettingSchema)
