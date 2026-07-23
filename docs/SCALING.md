# Scaling guide

## Horizontal API

- Run multiple PM2 cluster instances (`instances: max` in ecosystem)
- Sticky sessions if using in-memory state (prefer Redis sessions)
- Shared `storage/uploads` or object storage

## Queues

Isolate workers using `queues/registry.js`:

- `imis-sms`, `imis-email`, `imis-otp`, `imis-ai`

Scale: `pm2 start worker-sms.js -i 2`

## Database

- Index institution_id on hot tables
- Read replicas for reporting dashboards
- Connection pool: `DB_POOL_SIZE`

## Caching

- `REDIS_URL` for rate limits + session + dashboard summary cache
- CDN for `/public` static assets (version query `?v=`)

## Uploads

- Keep DB paths only (`/uploads/...` strings)
- Files on shared volume or S3
- Never store blobs in MySQL
