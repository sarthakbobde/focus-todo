import { buildApp } from './app.js'
import { openDb } from './db.js'

const secret = process.env.JWT_SECRET
if (!secret && process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production')

const app = await buildApp(openDb(), {
  jwtSecret: secret ?? 'dev-only-secret',
  corsOrigin: process.env.CORS_ORIGIN,
  logger: true,
})
await app.listen({ port: Number(process.env.PORT ?? 8787), host: '0.0.0.0' })
