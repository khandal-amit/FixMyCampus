# FixMyCampus v2 — Frontend

React + Vite frontend for the FixMyCampus campus issue-management platform.

## Requirements

- Node.js 20.19+ or 22.12+
- The FixMyCampus Express API running locally or deployed.

## Setup

From this directory:

```bash
npm install
```

Create a local `.env` file from the example:

```bash
cp .env.example .env
```

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

Set `VITE_API_URL` to the backend API base URL. For local development:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the development server:

```bash
npm run dev
```

Create a production build:

```bash
npm run build
npm run preview
```

## Deployment

Deploy this folder as the frontend project root (Vercel Root Directory: `frontend`).

Set the Vercel environment variable:

- `VITE_API_URL`: your deployed backend URL ending in `/api`, for example `https://your-api.example.com/api`.

The backend CORS configuration must allow the deployed frontend origin. Do not put MongoDB credentials, JWT secrets, or other server secrets in Vite environment variables: variables prefixed with `VITE_` are included in browser code.

## Current implementation notes

- Authentication uses the backend `POST /api/auth/login` endpoint and stores the JWT in browser local storage.
- User roles supported by the backend: `reporter`, `staff`, `supervisor`, and `admin`.
- Issue reporting uses `POST /api/issues` with multipart form data; the image field is named `image`.
- AI preview uses `POST /api/issues/classify`.
- Analytics endpoints are admin-only in the current backend.
- The backend currently implements password-reset token generation but does not send reset emails. A complete self-service reset flow needs an email-delivery integration.
- Some operational workflows (such as issue assignment, full status transitions, duplicate confirmation and detailed audit views) still need UI completion and end-to-end verification.

## Verification checklist

Before production release:

1. Run `npm install`.
2. Run `npm run build` and fix any build errors.
3. Test login separately for each role.
4. Verify issue reporting with and without an image.
5. Test issue status transitions and permission boundaries.
6. Test team creation, SLA rules, notifications and analytics against a non-production database.
7. Confirm backend CORS allows only intended frontend origins.
8. Verify the production frontend uses the correct `VITE_API_URL`.
