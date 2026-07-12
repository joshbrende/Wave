# Wavelength API

Backend API for Wavelength, an AI music streaming platform.

## Setup

```bash
cd apps/api
npm install
cp ../../.env.example ../../.env   # configure as needed
```

## Development

```bash
cd apps/api
npm run start:dev
```

The API listens on `http://localhost:3000` by default. Health check:

```
GET http://localhost:3000/v1/health
```

## Scripts

- `npm run build` — compile for production
- `npm run start:prod` — run compiled output
- `npm test` — run tests with Vitest
