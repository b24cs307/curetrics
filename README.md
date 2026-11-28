# CureTrics Healthcare Platform

CureTrics Healthcare (`Your Health. Our Priority.`) is a full-stack healthcare service booking platform built with React, Vite, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Node.js, Express, Socket.IO, PostgreSQL, and Prisma ORM. It preserves the existing CureTrics company website (`/`, `/services`, `/careers`, `/partnerships`, `/support`, `/privacy`, `/terms`, `/game`) while providing complete customer, admin, and partner healthcare portals.

## Architecture & Portals
- **Customer Healthcare Website (`/care`, `/care/*`)**: Hospital & disease/specialty search, doctor selection, 3 booking priority levels (`LOW`, `MEDIUM`, `HIGH`), slot double-booking prevention, Razorpay checkout, lab tests & home blood collection, PDF report downloads, hospital ride booking & tracking, pharmacy & prescriptions, medicine reminders, real-time Socket.IO doctor/support chat, customer care tickets, Emergency SOS (`112`), profile, saved addresses, and notifications.
- **Private Super Admin Panel (`/admin/login`, `/admin/dashboard`)**: Never linked in customer navigation. Manages analytics, customers, hospital applications & approvals, hospitals, doctors, specialties & diseases, appointments, priority pricing, labs/tests/reports, drivers/vehicles/rides, pharmacies/medicines/orders, payments & refunds, emergencies, support tickets & chats, broadcasts, platform settings, RBAC roles, and audit logs.
- **Partner Portals**:
  - Hospital Registration & Dashboard: `/hospital/register`, `/hospital/login`, `/hospital/dashboard`
  - Doctor Dashboard: `/doctor/login`, `/doctor/dashboard`
  - Laboratory Dashboard: `/lab/login`, `/lab/dashboard`
  - Pharmacy Dashboard: `/pharmacy/login`, `/pharmacy/dashboard`

## Local Development
1. `npm install`
2. Copy `.env.example` to `.env` (and ensure `server/.env` or root `.env` defines `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`).
3. `npm run db:generate`
4. `npm run db:deploy` (or `npx --workspace=server prisma migrate deploy`)
5. `npm run db:seed`
6. `npm run dev` (Frontend: `http://localhost:5173`, API + Socket.IO: `http://localhost:4000`)

## Testing
Run automated PostgreSQL integration tests:
```bash
npm --workspace=server test
```

## Production & Vercel Deployment
- `vercel.json` builds the frontend to `client/dist` (`npm run build`) and routes `/api/*` via `api/[...path].ts` to the Express API.
- Run `npm run db:deploy` and `npm run db:seed` once against your managed PostgreSQL instance (`DATABASE_URL`).
- Note: Socket.IO real-time transport works natively on persistent Node.js servers (`npm --workspace=server start`); serverless Vercel deployments fall back cleanly to REST polling for chat and notifications.
