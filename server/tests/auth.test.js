const request = require('supertest')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')

const { app } = require('../../server')
const { connectDB, disconnectDB } = require('../src/utils/db')
const Setting = require('../src/models/Setting')

let mongo

beforeAll(async () => {
  mongo = await MongoMemoryServer.create()
  process.env.MONGO_URI = mongo.getUri()
  await connectDB()
})

afterEach(async () => {
  const { collections } = mongoose.connection
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({}))
  )
})

afterAll(async () => {
  await disconnectDB()
  if (mongo) {
    await mongo.stop()
  }
})

describe('Auth signup flows', () => {
  it('creates a buyer when full location data is present', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({
        role: 'buyer',
        name: 'Marketplace Retailer',
        email: 'buyer@example.com',
        password: 'secret123',
        location: 'New Delhi, India',
      })
      .expect(201)

    expect(response.body).toHaveProperty('token')
    expect(response.body.user.role).toBe('buyer')

    const setting = await Setting.findOne({ userId: response.body.user.id }).lean()
    expect(setting?.profile?.location).toBeTruthy()
  })

  it('falls back gracefully when buyer location is missing', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({
        role: 'buyer',
        name: 'Buyer Without Location',
        email: 'buyer-nolocation@example.com',
        password: 'secret123',
      })
      .expect(201)

    const setting = await Setting.findOne({ userId: response.body.user.id }).lean()
    expect(setting?.profile?.location).toBe('Location not provided')
  })

  it('allows farmer signup even if farm location is omitted', async () => {
    const response = await request(app)
      .post('/api/auth/signup')
      .send({
        role: 'farmer',
        fullName: 'Farmer Foo',
        email: 'farmer@example.com',
        password: 'secret123',
      })
      .expect(201)

    expect(response.body.user.role).toBe('farmer')
    const setting = await Setting.findOne({ userId: response.body.user.id }).lean()
    expect(setting?.farm?.location).toBe('Location not provided')
  })
})
