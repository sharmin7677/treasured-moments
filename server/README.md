# The Friendship Vault - Backend API

Backend server for The Friendship Vault application.

## Getting Started

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create a `.env` file based on `.env.example`:
```bash
cp .env.example .env
```

3. Update `.env` with your configuration (optional for development):
```
PORT=5000
```

### Running the Server

**Development mode** (with auto-reload):
```bash
npm run dev
```

**Production mode**:
```bash
npm start
```

The server will start on `https://treasured-moments.vercel.app` (or your configured PORT).

### Health Check

Verify the server is running:
```bash
curl https://treasured-moments.vercel.app/api/health
```

Expected response:
```json
{
  "status": "ok",
  "message": "The Friendship Vault API is running",
  "timestamp": "2026-08-06T00:00:00.000Z"
}
```

## Project Structure

```
src/
├── index.js           # Server entry point
├── config/            # Configuration files
├── middleware/        # Express middleware
├── routes/            # API routes
├── controllers/       # Route controllers (future)
└── models/            # Database models (future)
```

## Features (Roadmap)

- [x] Express server setup
- [x] CORS configuration
- [x] Health check endpoint
- [ ] MongoDB integration
- [ ] Firebase admin SDK
- [ ] JWT authentication
- [ ] Cloudinary integration
- [ ] Secret Corner feature

## Image-card content

Image cards are stored as metadata in the MongoDB `contentCards`
collection. The image files remain in Cloudinary. Supported categories are:

- `letters`
- `wish-cards`
- `sorry-cards`
- `quranic-verses`
- `words-for-you`

Published-content reads require a verified Firebase ID token and an approved
vault-access status. Upload and management operations require a verified token
and the database-backed admin role. Uploads accept JPEG, PNG, or WebP images up
to 10 MB.

### Endpoints

| Method | Path | Access |
| --- | --- | --- |
| GET | `/api/content-cards/published/:category` | Approved authenticated user |
| GET | `/api/content-cards/admin?category=:category` | Admin |
| POST | `/api/content-cards` | Admin; multipart fields `image`, `category`, optional `altText`, `isPublished` |
| PATCH | `/api/content-cards/:id/publication` | Admin; JSON `{ "isPublished": true }` |
| PUT | `/api/content-cards/:id/image` | Admin; multipart field `image` |
| POST | `/api/content-cards/:id/retry-cleanup` | Admin |
| DELETE | `/api/content-cards/:id` | Admin |

The collection and its category/publication index are created automatically
when the API is first used; no data migration or new environment variables are
required.

## Video and hero-image uploads on Vercel

Video files (up to 100 MB) and hero images (up to 5 MB) are uploaded directly
from the browser to Cloudinary so the file does not pass through Vercel's
serverless request-body limit. The admin-only
`POST /api/media/upload/signature` endpoint validates the requested category,
file size, and type, then returns a short-lived upload signature. After
Cloudinary accepts the file, the client calls
`POST /api/media/upload/complete`; the server verifies the Cloudinary asset,
applies the category-specific checks, and only then creates the MongoDB media
record. Failed database writes trigger Cloudinary cleanup.

Hero images accept JPEG, PNG, or WebP up to 5 MB. Uploads generate a
non-destructive Cloudinary crop at 1050 × 1100 (21:22), using automatic
subject-aware framing; the original Cloudinary asset is retained. The API
stores the normalized delivery URL, and the frontend uses matching responsive
21:22 crops for existing hero records as well.

This flow uses the existing `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET` server environment variables. The API secret remains
server-side. Other image categories continue to use the existing multipart
`POST /api/media/upload` endpoint.

## Featured story video

The featured video is a reference to one existing video record; uploading a
video does not feature it automatically. `GET /api/media/featured` returns the
selected video for an authenticated user. Admins can replace or clear the
selection with `PUT /api/media/featured` and JSON `{ "videoId": "<media-id>" }`
or `{ "videoId": null }`. The selection is stored in the MongoDB
`siteSettings` collection, so existing media documents and Cloudinary assets
are unchanged.

## Firebase Admin credentials

For local development, place the downloaded service-account JSON at
`server/firebase-service-account.json`. This file is ignored by Git. The server
can also load a full JSON value from `FIREBASE_SERVICE_ACCOUNT_JSON` or the
legacy `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, and
`FIREBASE_PRIVATE_KEY` variables.

For Vercel, configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a secure environment
variable containing the full, valid JSON object. Do not rely on the local JSON
file in production. The private key may contain real line breaks or escaped
`\n` sequences; both are normalized by the initializer. If a service-account
key is pasted into a chat, log, or repository, revoke it and generate a new key.
