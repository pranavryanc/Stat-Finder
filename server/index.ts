import express, { type NextFunction, type Request, type Response } from 'express'
import { pool } from './db.js'

import {
  nbaBoxScore,
  nbaMetadata,
  nbaNearestCalendarDay,
  nbaQualityReport,
  searchNba,
} from './nbaRepository.js'
import { searchNbaAggregate } from './nbaAggregateRepository.js'

import {
  nflBoxScore,
  nflMetadata,
  nflNearestCalendarDay,
  nflQualityReport,
  searchNfl,
} from './nflRepository.js'
import { searchNflAggregate } from './nflAggregateRepository.js'

import {
  wnbaBoxScore,
  wnbaMetadata,
  wnbaNearestCalendarDay,
  wnbaQualityReport,
  searchWnba,
} from './wnbaRepository.js'
import { searchWnbaAggregate } from './wnbaAggregateRepository.js'

const app = express()
const port = Number(process.env.PORT ?? 8787)
const allowedOrigin = process.env.ALLOWED_ORIGIN?.trim()
const configuredProxyHops = process.env.TRUST_PROXY_HOPS
const proxyHops = configuredProxyHops ? Number(configuredProxyHops) : 0

if (!Number.isInteger(proxyHops) || proxyHops < 0) {
  throw new Error('TRUST_PROXY_HOPS must be a non-negative integer.')
}

app.set('trust proxy', proxyHops)
app.disable('x-powered-by')

const requestBuckets = new Map<string, { count: number; resetAt: number }>()
const rateLimit = (scope: string, maxRequests: number, windowMs: number) =>
  (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now()
    const key = scope + ':' + (req.ip || req.socket.remoteAddress || 'unknown')
    let bucket = requestBuckets.get(key)

    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs }
      requestBuckets.set(key, bucket)
    }

    if (bucket.count >= maxRequests) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))))
      return res.status(429).json({ error: 'Too many requests. Please try again later.' })
    }

    bucket.count += 1
    res.setHeader('RateLimit-Limit', String(maxRequests))
    res.setHeader('RateLimit-Remaining', String(Math.max(0, maxRequests - bucket.count)))
    res.setHeader('RateLimit-Reset', String(Math.ceil(bucket.resetAt / 1000)))
    next()
  }

setInterval(() => {
  const now = Date.now()
  for (const [key, bucket] of requestBuckets) {
    if (bucket.resetAt <= now) requestBuckets.delete(key)
  }
}, 60_000).unref()

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  next()
})

app.use('/api', rateLimit('api', 300, 15 * 60_000))
app.use('/api', (req, res, next) => {
  if (req.method === 'POST') return rateLimit('search', 120, 15 * 60_000)(req, res, next)
  next()
})

app.use((req, res, next) => {
  const origin = req.get('Origin')
  if (allowedOrigin && origin === allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
    res.vary('Origin')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
    res.setHeader('Access-Control-Max-Age', '600')
  }

  if (req.method === 'OPTIONS') {
    if (origin && (!allowedOrigin || origin !== allowedOrigin)) {
      return res.status(403).end()
    }
    return res.sendStatus(204)
  }

  next()
})

app.use(express.json({ limit: '1mb' }))

app.get('/api/health', async (_req, res) => {
  try {
    const result = await pool.query('SELECT now() AS database_time')

    res.json({
      ok: true,
      database: 'connected',
      databaseTime: result.rows[0]?.database_time ?? null,
    })
  } catch (error) {
    console.error(error)
    res.status(503).json({
      ok: false,
      database: 'unavailable',
    })
  }
})

/* -------------------------------------------------------------------------- */
/* NBA                                                                        */
/* -------------------------------------------------------------------------- */

app.get('/api/nba/meta', async (_req, res) => {
  try {
    res.json(await nbaMetadata())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NBA database is not ready. Run the schema and ingestion steps.',
    })
  }
})

app.get('/api/nba/qa', async (_req, res) => {
  try {
    res.json(await nbaQualityReport())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NBA quality report failed.',
    })
  }
})

app.post('/api/nba/search', async (req, res) => {
  try {
    res.json(await searchNba(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NBA search failed.',
    })
  }
})

app.post('/api/nba/aggregate-search', async (req, res) => {
  try {
    res.json(await searchNbaAggregate(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NBA aggregate search failed.',
    })
  }
})

app.get('/api/nba/calendar-day', async (req, res) => {
  try {
    const month = Number(req.query.month)
    const day = Number(req.query.day)

    res.json(await nbaNearestCalendarDay(month, day))
  } catch (e) {
    console.error(e)
    res.status(400).json({
      error: 'Calendar-day lookup failed.',
    })
  }
})

app.get('/api/nba/games/:gameId', async (req, res) => {
  try {
    const game = await nbaBoxScore(req.params.gameId)

    if (!game) {
      return res.status(404).json({
        error: 'Game not found',
      })
    }

    res.json(game)
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'Box score lookup failed.',
    })
  }
})

/* -------------------------------------------------------------------------- */
/* WNBA                                                                       */
/* -------------------------------------------------------------------------- */

app.get('/api/wnba/meta', async (_req, res) => {
  try {
    res.json(await wnbaMetadata())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'WNBA database is not ready. Run the WNBA schema and ingestion steps.',
    })
  }
})

app.get('/api/wnba/qa', async (_req, res) => {
  try {
    res.json(await wnbaQualityReport())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'WNBA quality report failed.',
    })
  }
})

app.post('/api/wnba/search', async (req, res) => {
  try {
    res.json(await searchWnba(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'WNBA search failed.',
    })
  }
})

app.post('/api/wnba/aggregate-search', async (req, res) => {
  try {
    res.json(await searchWnbaAggregate(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'WNBA aggregate search failed.',
    })
  }
})

app.get('/api/wnba/calendar-day', async (req, res) => {
  try {
    const month = Number(req.query.month)
    const day = Number(req.query.day)

    res.json(await wnbaNearestCalendarDay(month, day))
  } catch (e) {
    console.error(e)
    res.status(400).json({
      error: 'WNBA calendar-day lookup failed.',
    })
  }
})

app.get('/api/wnba/games/:gameId', async (req, res) => {
  try {
    const game = await wnbaBoxScore(req.params.gameId)

    if (!game) {
      return res.status(404).json({
        error: 'Game not found',
      })
    }

    res.json(game)
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'WNBA box score lookup failed.',
    })
  }
})

/* -------------------------------------------------------------------------- */
/* NFL                                                                        */
/* -------------------------------------------------------------------------- */

app.get('/api/nfl/meta', async (_req, res) => {
  try {
    res.json(await nflMetadata())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NFL database is not ready. Run db/003_nfl.sql and the NFL ingestion script.',
    })
  }
})

app.get('/api/nfl/qa', async (_req, res) => {
  try {
    res.json(await nflQualityReport())
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NFL quality report failed.',
    })
  }
})

app.get('/api/nfl/calendar-day', async (req, res) => {
  try {
    const month = Number(req.query.month)
    const day = Number(req.query.day)

    res.json(await nflNearestCalendarDay(month, day))
  } catch (e) {
    console.error(e)
    res.status(400).json({
      error: 'NFL calendar-day lookup failed.',
    })
  }
})

app.post('/api/nfl/search', async (req, res) => {
  try {
    res.json(await searchNfl(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NFL search failed.',
    })
  }
})

app.post('/api/nfl/aggregate-search', async (req, res) => {
  try {
    res.json(await searchNflAggregate(req.body))
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NFL aggregate search failed.',
    })
  }
})

app.get('/api/nfl/games/:gameId', async (req, res) => {
  try {
    const game = await nflBoxScore(req.params.gameId)

    if (!game) {
      return res.status(404).json({
        error: 'Game not found',
      })
    }

    res.json(game)
  } catch (e) {
    console.error(e)
    res.status(500).json({
      error: 'NFL box score lookup failed.',
    })
  }
})

app.listen(port, () =>
  console.log(`Stat Finder API running at http://localhost:${port}`),
)