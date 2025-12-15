const mongoose = require('mongoose')

let isConnected = false
let listenersAttached = false

function getMongoUri() {
  return process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/d3hackathon'
}

function attachEventListeners() {
  if (listenersAttached) return
  mongoose.set('strictQuery', true)
  mongoose.connection.on('connected', () => console.log('MongoDB connected'))
  mongoose.connection.on('error', (err) => console.error('MongoDB error:', err))
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'))
  listenersAttached = true
}

async function connectDB() {
  if (isConnected) return mongoose.connection
  attachEventListeners()
  await mongoose.connect(getMongoUri(), {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  })
  isConnected = true
  return mongoose.connection
}

async function disconnectDB() {
  if (!isConnected) return
  await mongoose.disconnect()
  isConnected = false
}

module.exports = { connectDB, disconnectDB }
