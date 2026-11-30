# FloodLoop AI

**Flood awareness, community reporting, and safer route guidance for Maharashtra.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-2563eb?style=for-the-badge)](https://feature-neon-postgres.d1svf03szt8frd.amplifyapp.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![AWS](https://img.shields.io/badge/AWS-Amplify-ff9900?style=for-the-badge&logo=awsamplify&logoColor=white)](https://aws.amazon.com/amplify/)

FloodLoop AI is a mobile-first, installable web application (PWA) for exploring flood risk, submitting community observations, planning safer routes, receiving email alerts, and viewing weather context across Maharashtra. It combines an interactive Leaflet map with regional risk dashboards, multilingual content, image analysis, report storage, and a conversational safety assistant.

## Live Demo

- AWS Amplify: <https://feature-neon-postgres.d1svf03szt8frd.amplifyapp.com>

> **Prototype notice:** Many values displayed by the live demo are mock or demonstration data. Mock hotspot, report, alert, routing, weather, and image-analysis behavior must not be treated as authoritative or used for emergency decisions.

## Table of Contents

- [Features](#features)
- [Technology Stack](#technology-stack)
- [Architecture](#architecture)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Database](#database)
- [API Reference](#api-reference)
- [Email Alerts](#email-alerts)
- [Safety Assistant](#safety-assistant)
- [Project Structure](#project-structure)
- [Scripts](#scripts)
- [Deployment](#deployment)
- [Mock Data and Safety Notice](#mock-data-and-safety-notice)
- [Contributing](#contributing)
- [License](#license)

## Features

| Feature | Description |
|---|---|
| **Flood-risk map** | Interactive Leaflet map for Mumbai, Thane, Pune, Kolhapur, Sangli, and Chiplun. Hotspots have a 0–100 risk score and regional flood context. |
| **Regional dashboard** | Statewide risk summary, location status, rainfall simulation, and the highest-risk locations in the current view. |
| **Community reports** | Submit flood observations with location, report type, severity, photo, and optional details. Reports are public, paginated, filterable, and can be stored through Prisma. |
| **Safe route planning** | Produces vehicle-aware routes for bike, car, bus, or walking, with route comparison and safety-oriented risk scoring. |
| **Weather context** | Retrieves current conditions and a short rainfall outlook through Open-Meteo. |
| **Email alerts** | Supports double opt-in email subscriptions filtered by district or location. |
| **Multilingual UI** | English, Marathi, and Hindi language switching. |
| **Progressive Web App** | Installable browser experience with responsive layouts. |
| **Resilient demo mode** | Falls back to mock or local data when external services, credentials, or provider integrations are unavailable. |

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 App Router |
| Language | TypeScript |
| UI | React 19, Tailwind CSS 4 |
| Maps and charts | Leaflet, React Leaflet, OpenStreetMap, Recharts |
| Database | Prisma ORM with SQLite locally and PostgreSQL in production |
| Hosting | AWS Amplify Hosting |
| Object storage | Amazon S3 for private report photos |
| Image analysis | Amazon Bedrock or Amazon Rekognition; mock provider for demos |
| Conversational AI | Google Gemini with provider fallbacks |
| Email | Amazon SES, SMTP, or console logging |
| Weather, geocoding, routing | Open-Meteo, Nominatim, and OSRM |
| Testing | Vitest |

## Architecture

```mermaid
flowchart LR
    User[Mobile / Browser PWA] --> App[Next.js on AWS Amplify]

    App --> Weather[Open-Meteo]
    App --> Geocode[Nominatim]
    App --> Routes[OSRM]
    App --> LLM[Gemini Safety Assistant]

    App -->|Reports and subscriptions| DB[(SQLite / PostgreSQL via Prisma)]
    App -->|Presigned upload| S3[Amazon S3]
    App -->|Image analysis| AWS[Bedrock / Rekognition]
    App -->|Alert email| Email[SES / SMTP]
```

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- Optional AWS resources, S3 bucket, IAM role, or Gemini API key

The app can run locally in demo mode when external credentials are not configured.

### Installation

```bash
# Replace the URL with this repository's URL
git clone <repository-url>
cd <repository-folder>
npm install
cp .env.example .env.local
```

### Set up the database

```bash
npx prisma migrate dev
npx prisma generate
npx prisma db seed
```

The seed script creates demonstration Maharashtra flood reports.

### Run the application

```bash
npm run dev
```

Open <http://localhost:3000>.

## Configuration

Set values in `.env.local` for local development or in AWS Amplify environment variables for deployment.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Use `file:./dev.db` locally and a hosted PostgreSQL URL in production. |
| `AWS_REGION` | With AWS services | AWS region, for example `ap-south-1`. |
| `ANALYZE_PROVIDER` | No | `mock`, `bedrock`, or `rekognition`. Defaults conceptually to the configured demo provider. |
| `BEDROCK_MODEL_ID` | With Bedrock | Vision-capable Bedrock model identifier. |
| `S3_BUCKET` | With photo uploads | Private S3 bucket for report photos. |
| `LLM_PROVIDER` | With chatbot | Set to `gemini`. |
| `LLM_API_KEY` | With chatbot | Google AI Studio API key. Server-side only. |
| `LLM_MODEL` | With chatbot | Gemini model, for example `gemini-2.5-flash`. |
| `EMAIL_PROVIDER` | No | `ses`, `smtp`, or `console`. Defaults to `console`. |
| `OSRM_BASE_URL` | No | Routing service base URL. |

> **Security:** Never commit credentials or secrets. Use an IAM role or the standard AWS credential chain instead of hardcoding access keys.

## Database

FloodLoop uses Prisma with SQLite for local development.

AWS Amplify Hosting does not provide persistent local disk storage for this application. For production, use a hosted PostgreSQL database such as Amazon RDS, Neon, or Supabase:

1. Set `provider = "postgresql"` in `prisma/schema.prisma`.
2. Set `DATABASE_URL` in Amplify environment variables.
3. Run `npx prisma migrate deploy` against the production database.

## API Reference

| Route | Method | Description |
|---|---|---|
| `/api/weather` | GET | Weather and rainfall data for a location. |
| `/api/geocode` | GET | Resolves place names to coordinates. |
| `/api/upload-url` | POST | Issues a short-lived private S3 presigned upload URL. |
| `/api/analyze` | POST | Runs mock, Bedrock, or Rekognition analysis on an uploaded image. |
| `/api/reports` | GET, POST | Lists paginated and filterable public reports or creates a report. |
| `/api/reports/[id]` | GET | Fetches a public report or returns `404` if it does not exist. |
| `/api/routes` | GET | Returns de-duplicated vehicle-aware routes with safety scores. |
| `/api/alerts/subscribe` | POST | Registers an email subscription and sends a confirmation link. |
| `/api/alerts/confirm` | GET | Confirms a subscription using a token. |
| `/api/alerts/unsubscribe` | GET | Unsubscribes using a token. |
| `/api/chat` | POST | Sends a prompt to the Safety Assistant. |

### API Examples

```bash
# Create a report
curl -X POST http://localhost:3000/api/reports \
  -H "Content-Type: application/json" \
  -d '{"type":"waterlogging","description":"Knee-deep water near Dadar TT","latitude":19.0178,"longitude":72.8478,"severity":"high"}'

# List active reports
curl "http://localhost:3000/api/reports?status=active&limit=10"

# Subscribe to email alerts
curl -X POST http://localhost:3000/api/alerts/subscribe \
  -H "Content-Type: application/json" \
  -d '{"email":"commuter@example.com","district":"Mumbai"}'

# Get vehicle-aware routes
curl "http://localhost:3000/api/routes?from=19.0178,72.8478&to=19.1197,72.8464&vehicle=bike"

# Ask the Safety Assistant
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"Is it safe to drive through water?","history":[],"riskLevel":"high","language":"en"}'
```

## Email Alerts

Set `EMAIL_PROVIDER` to:

- `ses` for Amazon SES. SES sandbox recipients must be verified until production access is granted.
- `smtp` for an SMTP server.
- `console` to print confirmation and unsubscribe links to the server console. This is the safest local-development default.

## Safety Assistant

The assistant accepts a risk level, language, chat history, and the current user message. Gemini is used when configured; configured fallbacks or demo responses keep the interface usable when an AI provider is unavailable.

The assistant is a prototype and may provide incomplete or incorrect guidance. It must not replace emergency services or official disaster-management advice.

## Project Structure

```text
app/          Next.js pages, layouts, styles, and API routes
components/   Map, reporting, risk, route, alert, and language UI
lib/          Geospatial, risk, storage, AI, email, and localization utilities
prisma/       Database schema, migrations, and seed script
data/         Demonstration flood-hotspot data
public/       PWA manifest and application assets
tests/        Vitest unit and API tests
```

## Scripts

```bash
npm run dev      # Start the development server
npm run build    # Create a production build
npm run start    # Start the production server
npm run lint     # Run ESLint
npm test         # Run Vitest unit and API tests
```

## Deployment

The application is deployed with AWS Amplify Hosting. For AWS resource setup, IAM permissions, and Amplify configuration, see [DEPLOY.md](DEPLOY.md).

## Mock Data and Safety Notice

> **FloodLoop AI is a prototype for hackathon and demonstration use. It must not be relied on for emergency decision-making.** In an emergency, contact local authorities and official services.

The repository explicitly uses mock data for demonstration purposes:

- `data/hotspots.json` contains demonstration flood hotspots with estimated coordinates and vulnerability values.
- Seeded reports and database fallback reports are sample records, not verified incident reports.
- Mock image analysis can generate illustrative results rather than real visual or infrastructure assessments.
- Rainfall simulation, route-risk scores, and chatbot responses may be synthetic or approximate.
- External weather, geocoding, and routing services provide live or third-party data, but they may be rate-limited and must be validated before operational use.

Before production deployment:

- Replace demonstration hotspots and seed records with verified data from MCGM/BMC, IMD, irrigation departments, and state disaster-management authorities.
- Integrate authoritative real-time weather, road-closure, and flood-warning feeds.
- Validate all routing and hazard recommendations with transport and civil authorities.
- Establish moderation and abuse-prevention processes for community reports.
- Replace public Nominatim and OSRM demo services when production-grade traffic or rate limits require it.
- Define incident-review, correction, and audit processes for public flood information.

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make focused changes with clear commit messages.
4. Run `npm run lint`, `npm test`, and `npm run build`.
5. Open a pull request with testing details and implementation context.

## License

No license has been specified. A license file should be added before the project is reused or distributed externally.
