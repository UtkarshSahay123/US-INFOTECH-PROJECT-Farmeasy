require('dotenv').config()
const path = require('path')
const fs = require('fs')
const { connectDB } = require('./db')
const User = require('../models/User')
const Crop = require('../models/Crop')
const Setting = require('../models/Setting')

const DATA_DIR = path.join(__dirname, '..', 'data')

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch (e) {
    return []
  }
}

async function run() {
  await connectDB()

  const usersPath = path.join(DATA_DIR, 'users.json')
  const cropsPath = path.join(DATA_DIR, 'crops.json')
  const settingsPath = path.join(DATA_DIR, 'settings.json')

  const users = readJson(usersPath)
  const crops = readJson(cropsPath)
  const settings = readJson(settingsPath)

  console.log(`Seeding ${users.length} users, ${crops.length} crops, ${settings.length} settings`)

  // Wipe existing data for a clean seed
  await Promise.all([
    User.deleteMany({}),
    Crop.deleteMany({}),
    Setting.deleteMany({}),
  ])

  // Insert users and keep id map from old numeric id -> new ObjectId
  const idMap = new Map()
  for (const u of users) {
    const doc = await User.create({
      role: u.role || 'farmer',
      name: u.name || 'User',
      email: String(u.email || '').toLowerCase(),
      passwordHash: u.passwordHash,
    })
    idMap.set(u.id, doc._id)
  }

  for (const c of crops) {
    const userId = idMap.get(Number(c.userId))
    if (!userId) continue
    await Crop.create({
      userId,
      name: c.name,
      acreage: Number(c.acreage) || 0,
      status: c.status || 'Planted',
      yourPrice: Number(c.yourPrice) || 0,
      marketPrice: Number(c.marketPrice) || 0,
      icon: c.icon || '🌱',
    })
  }

  for (const s of settings) {
    const userId = idMap.get(Number(s.userId))
    if (!userId) continue
    await Setting.create({
      userId,
      farm: s.farm || {},
      profile: s.profile || {},
      notifications: s.notifications || {},
    })
  }

  console.log('Seed completed')
  process.exit(0)
}

run().catch(err => {
  console.error(err)
  process.exit(1)
})
