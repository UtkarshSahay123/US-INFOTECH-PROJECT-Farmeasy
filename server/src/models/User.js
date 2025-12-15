const mongoose = require('mongoose')

const UserSchema = new mongoose.Schema({
  role: { type: String, enum: ['farmer', 'buyer'], default: 'farmer' },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
}, { timestamps: true })

module.exports = mongoose.model('User', UserSchema)
