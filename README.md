# FloodLoop AI

**Flood awareness, crowd-sourced reporting, and safer route guidance for Maharashtra.**

[![Live Demo](https://img.shields.io/badge/Live-Demo-2563eb?style=for-the-badge)](https://feature-neon-postgres.d1svf03szt8frd.amplifyapp.com)
[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![AWS](https://img.shields.io/badge/AWS-Amplify-ff9900?style=for-the-badge&logo=awsamplify&logoColor=white)](https://aws.amazon.com/amplify/)

FloodLoop AI is a mobile-first, installable web application (PWA) that helps people across Maharashtra understand flood risk and travel more safely during heavy rain. It combines an interactive risk map, community flood reports, live weather context, AI-assisted image analysis, vehicle-aware route suggestions, and a grounded safety assistant in a single multilingual experience.

**Live demos**

- AWS Amplify: <https://feature-neon-postgres.d1svf03szt8frd.amplifyapp.com>
- Vercel: <https://aws-six-zeta.vercel.app>

---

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
- [Data and Safety Notice](#data-and-safety-notice)
- [Contributing](#contributing)
- [License](#license)

---

## Features

| Feature | Description |
|---|---|
| **Flood-risk map** | Interactive map of flood hotspots across six regions (Mumbai, Thane, Pune, Kolhapur, Sangli, Chiplun) built with Leaflet and OpenStreetMap. Each hotspot carries a 0–100 risk score. |
| **Regional dashboard** | Statewide risk summary, per-region status, and the five highest-risk locations, with a rainfall simulation mode for what-if exploration. |
| **Community reports** | Submit flood observations with location, type, severity, and optional photos. Reports are public, paginated, and filterable. |
| **AI image analysis** | Assess uploaded flood scenes with Amazon Bedrock or Amazon Rekognition. |
| **Safe route planning** | Computes 2–3 de-duplicated routes per request for `bike`, `car`, `bus`, or `walk`, each with a 0–100 safety score based on flood-risk exposure. |
| **Weather context** | Current conditions and a six-hour rainfall outlook for the selected location via Open-Meteo. |
| **Safety Assistant** | Gemini-powered chatbot grounded in FloodLoop precaution guidance and the user's current risk level. |
| **Email alerts** | Double opt-in subscriptions for severe flood reports, filterable by district or area. |
| **Multilingual UI** | English, Marathi, and Hindi. |
| **Progressive Web App** | Installable on mobile and desktop. |
| **Resilient demo mode** | Falls back to local or mock data when cloud services are unavailable. |

---

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| UI | React 19, Tailwind CSS 4 |
| Maps and charts | Leaflet, React Leaflet, OpenStreetMap, Recharts |
| Database | Prisma ORM with SQLite (local) and PostgreSQL (production) |
| Hosting | AWS Amplify Hosting |
| Object storage | Amazon S3 (private report photos) |
| Image analysis | Amazon Bedrock, Amazon Rekognition |
| Conversational AI | Google Gemini |
| Email | Amazon SES, SMTP, or console logging |
| Weather, geocoding, routing | Open-Meteo, Nominatim, OSRM |
| Testing | Vitest |

---

## Architecture

```mermaid
flowchart LR
    User[Mobile / Browser PWA] --> App[Next.js on AWS Amplify]

    App --> Weather[Open-Meteo]
    App --> Geocode[Nominatim]
    App --> Routes[OSRM]

    App -->|Reports, subscriptions| DB[(PostgreSQL via Prisma)]
    App -->|Presigned upload| S3[Amazon S3]
    App -->|Vision analysis| Bedrock[Amazon Bedrock]
    App -->|Fallback analysis| Rekognition[Amazon Rekognition]
    App -->|Safety chat| Gemini[Google Gemini]
    App -->|Alert emails| Email[Amazon SES / SMTP]
```

---

## Getting Started

### Prerequisites

- Node.js 20 or later
- npm
- Optional: AWS credentials and a Gemini API key. Without them the app runs in demo mode.

### Installation

```bash
git clone <repository-url>
cd <repository-folder>
npm install
cp .env.example .env.local
```

### Set up the database

```bash
npx prisma migrate dev     # apply migrations
npx prisma generate        # generate the Prisma client
npx prisma db seed         # seed sample Maharashtra flood reports
```

### Run the app

```bash
npm run dev
```

Open <http://localhost:3000>.

---

## Configuration

Set these values in `.env.local` for local development, or in the AWS Amplify environment variable settings for deployment.

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Yes | Database connection string. Use `file:./dev.db` locally and a hosted PostgreSQL URL in production. |
| `ANALYZE_PROVIDER` | No | `bedrock`, `rekognition`, or `mock`. Defaults to `mock`. |
| `BEDROCK_MODEL_ID` | With Bedrock | Vision-capable Bedrock model ID. |
| `AWS_REGION` | With AWS services | AWS region, for example `ap-south-1`. |
| `S3_BUCKET` | With photo uploads | Private S3 bucket for report photos. |
| `LLM_PROVIDER` | With chatbot | Set to `gemini`. |
| `LLM_API_KEY` | With chatbot | Google AI Studio API key. Server-side only. |
| `LLM_MODEL` | With chatbot | Gemini model, for example `gemini-2.5-flash`. |
| `EMAIL_PROVIDER` | No | `ses`, `smtp`, or `console`. Defaults to `console`. |

> **Security:** Never commit credentials or secrets. Use an IAM role, service role, or the standard AWS credential chain.

---

## Database

FloodLoop uses Prisma with SQLite for local development.

AWS Amplify Hosting has no persistent local disk, so **production deployments must use a hosted PostgreSQL database** such as Amazon RDS, Neon, or Supabase. To switch:

1. Set `provider = "postgresql"` in `prisma/schema.prisma`.
2. Set `DATABASE_URL` in the Amplify environment variables.
3. Run `npx prisma migrate deploy` against the production database.

---

## API Reference

| Route | Method | Description |
|---|---|---|
| `/api/weather` | GET | Weather and rainfall data for a location. |
| `/api/geocode` | GET | Resolves place names to coordinates. |
| `/api/upload-url` | POST | Issues a short-lived, private S3 presigned upload URL. |
| `/api/analyze` | POST | Runs Bedrock or Rekognition analysis on an uploaded image. |
| `/api/reports` | GET, POST | Lists paginated, filterable public reports (GET); creates a report and returns `201` (POST). |
| `/api/reports/[id]` | GET | Fetches a single public report; returns `404` if not found. |
| `/api/routes` | GET | Returns 2–3 vehicle-aware routes with 0–100 safety scores. |
| `/api/alerts/subscribe` | POST | Registers an email and optional district or area, then sends a confirmation link. |
| `/api/alerts/confirm` | GET | Confirms a subscription using a token. |
| `/api/alerts/unsubscribe` | GET | Unsubscribes using a token. |
| `/api/chat` | POST | Gemini-powered Safety Assistant. |

### Examples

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

---

## Email Alerts

Set `EMAIL_PROVIDER` to one of:

- `ses` for Amazon SES. In SES sandbox mode, emails go only to verified recipient addresses until production access is granted.
- `smtp` for any SMTP server.
- `console` (default) logs emails, including confirmation and unsubscribe links, to the server console. Use this for local development.

---

## Safety Assistant

The assistant runs server-side only. `lib/llm.ts` builds the Gemini `systemInstruction` from the following, all sourced from `lib/i18n.ts`, plus the user's current `riskLevel`:

- Do's and Don'ts during floods
- River flood safety
- Ghat landslide safety
- Emergency helplines

To customize it, edit `SAFETY_ASSISTANT_SYSTEM_PROMPT` in `lib/llm.ts` and `chatChips` in `lib/i18n.ts`.

---

## Project Structure

```text
app/          Next.js pages, layouts, styles, and API routes
components/   Map, reporting, risk, route, alert, and language UI
lib/          Geospatial, risk, storage, LLM, and localization utilities
prisma/       Schema, migrations, and seed script
data/         Demonstration hotspot data
public/       PWA manifest and application icons
```

---

## Scripts

```bash
npm run dev      # Start the development server
npm run build    # Create a production build
npm run start    # Start the production server
npm run lint     # Run ESLint
npm test         # Run Vitest unit and API tests
```

---

## Deployment

The application is deployed with AWS Amplify Hosting. For AWS resource setup, IAM permissions, and Amplify configuration, see the [deployment guide](DEPLOY.md).

---

## Data and Safety Notice

> **FloodLoop AI is a prototype built for hackathon use. It must not be relied on for emergency decision-making.** In an emergency, contact local authorities.

The 18 demonstration hotspots in `data/hotspots.json` use estimated coordinates, elevations, and vulnerability scores.

Before any production deployment:

- Replace demonstration data with verified data from MCGM/BMC, IMD, irrigation departments, and state disaster-management authorities.
- Integrate authoritative real-time weather and road-closure feeds.
- Validate all routing and hazard recommendations.
- Put moderation and abuse-prevention processes in place for community reports.
- Replace the public Nominatim and OSRM demo services, which are rate-limited and carry no production-grade traffic or closure data.

---

## Contributing

1. Fork the repository.
2. Create a feature branch.
3. Make your changes with clear commit messages.
4. Run `npm run lint`, `npm test`, and `npm run build`.
5. Open a pull request describing the change and how it was tested.

---

## License

No license has been specified. Add a license file before reusing or distributing this project.
