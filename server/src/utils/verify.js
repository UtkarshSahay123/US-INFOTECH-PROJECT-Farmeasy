require('dotenv').config()
const { connectDB } = require('./db')
const User = require('../models/User')
const Crop = require('../models/Crop')
const Setting = require('../models/Setting')
const mongoose = require('mongoose')

async function run() {
  const conn = await connectDB()
  const db = mongoose.connection.db
  const name = db.databaseName
  const [users, crops, settings] = await Promise.all([
    User.countDocuments({}),
    Crop.countDocuments({}),
    Setting.countDocuments({}),
  ])
  console.log(`DB: ${name}`)
  console.log({ users, crops, settings })
  process.exit(0)
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
