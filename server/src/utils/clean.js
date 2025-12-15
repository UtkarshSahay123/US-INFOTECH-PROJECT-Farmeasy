require('dotenv').config()
const { connectDB } = require('./db')
const mongoose = require('mongoose')

async function run() {
  const conn = await connectDB()
  const dbName = conn.name || (conn.db && conn.db.databaseName)
  console.log(`Connected to ${dbName} — dropping database...`)
  await mongoose.connection.db.dropDatabase()
  console.log('Database dropped. All data removed.')
  process.exit(0)
}

run().catch(err => {
  console.error('Clean failed:', err)
  process.exit(1)
})
