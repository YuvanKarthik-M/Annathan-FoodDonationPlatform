# Annathan — Food Donation & Rescue Network

Annathan is a full-stack food rescue platform that connects food donors (restaurants, events, households) with verified NGOs using geospatial nearest-partner matching within a 50 km radius, real-time expiry tracking, email OTP verification, and admin moderation.

Live Link: https://annathan-fooddonation.vercel.app/

---

## Features

- **Email OTP Account Verification**:
  - Account registration (`Donor` or `NGO / Organization`) requires verifying a 6-digit OTP sent via email (`5-minute` expiry, live countdown timer, and `60-second` resend cooldown) before setting a password and creating the account.
- **Admin Approval Workflow for NGOs**:
  - Newly registered NGOs require administrator approval before they can sign in, appear on the coverage map, or receive donation dispatches.
  - Unapproved NGO login attempts display an **Admin approval pending** notice, and approved NGOs receive an approval confirmation email.
- **Geospatial Auto-Matching & Sequential Waterfall Routing**:
  - Donors pin their pickup location on an interactive Leaflet map (with a **Use Current Location** option).
  - Donations are automatically assigned to the nearest approved, unblocked, online NGO within `50 km`.
  - If an NGO passes (`rejected`), the backend automatically routes the request to the next nearest eligible NGO.
- **Time-Limited Pickup & Automated Apology Emails**:
  - Each donation has an expiration `timeLimit` that continues running after an NGO accepts the request.
  - Donors receive an email when an NGO accepts their donation (including NGO contact details).
  - Completion (`Mark Completed`) is blocked once `timeLimit` passes, and a background sweep checks every 30 seconds to mark uncollected accepted donations as `expired` and email an apology to the donor.
- **Role-Based Dashboards (Dark Theme + Ant Design)**:
  - **Donor Dashboard**: KPI cards (`Total Donations`, `Active Donations` excluding expired items), 3-column donation grid, split-screen map/form donation posting, and profile settings.
  - **NGO Dashboard**: Header `ONLINE`/`OFFLINE` dispatch toggle, 3 KPI cards (`Total Operations`, `Pending Requests`, `Active Operations`), unified **Live Operations** grid with `All` / `Pending` / `Active` filter, **Past Operations History**, HQ location picker, and profile settings.
  - **Admin Dashboard**: Platform KPIs, **Pending NGO Approvals** directly on Overview, global NGO coverage map, **NGO Directory & Access Control** (Approve, Block/Unblock, Delete), **Manage Admins**, and profile settings.

---

## Tech Stack

- **Frontend**: React 19, Vite, Ant Design (`antd`), React Router DOM, Leaflet / React Leaflet, Lucide React, Framer Motion
- **Backend**: Node.js, Express 5, Mongoose (MongoDB 2dsphere geospatial indexing), bcryptjs, Nodemailer

---

## Project Structure

```text
Food Donation/
├── backend/
│   ├── models/
│   │   ├── Donation.js      # Donation schema (2dsphere location, status, expiry, apologyEmailSent)
│   │   ├── Otp.js           # Hashed OTP records with MongoDB TTL expiration
│   │   └── User.js          # User schema (donor / ngo / admin, isApproved, isBlocked, isOnline)
│   ├── package.json
│   └── server.js            # Express API, geospatial matching, email helper & expiry sweep
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── Dashboards.jsx
│   │   │   ├── Home.jsx
│   │   │   └── Login.jsx
│   │   ├── api.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
└── README.md
```

---

## Setup & Installation

### 1. Backend Setup

```bash
cd backend
npm install
```

Create a `backend/.env` file with your MongoDB connection string, port, and email credentials:

```env
MONGO_URI=your_mongodb_connection_string
PORT=5000

# Option A: Gmail (requires a Google App Password)
EMAIL_USER=yourgmail@gmail.com
EMAIL_PASS=your_16_char_app_password

# Option B: Custom SMTP (used if SMTP_HOST, SMTP_USER, SMTP_PASS are set)
# SMTP_HOST=smtp.example.com
# SMTP_PORT=587
# SMTP_SECURE=false
# SMTP_USER=your_smtp_username
# SMTP_PASS=your_smtp_password
# SMTP_FROM=no-reply@yourdomain.com
```

> **Note**: If email credentials are omitted in local development, OTPs and mail notifications are logged to the backend console instead of being sent.

Start the backend server:

```bash
# Development (with nodemon)
npm run dev

# Or production
npm start
```

### 2. Frontend Setup

```bash
cd frontend
npm install
```

By default, `frontend/src/api.js` connects to `VITE_API_URL` or `http://localhost:5000`. To override the API base URL, configure `VITE_API_URL` in `frontend/.env` or `frontend/.env.production`.

Run the frontend:

```bash
# Development server
npm run dev

# Production build
npm run build

# Lint
npm run lint
```

---

## Key API Endpoints

| Area | Method & Path | Description |
| :--- | :--- | :--- |
| Auth | `POST /api/auth/send-otp` | Generate and email a 6-digit signup OTP |
| Auth | `POST /api/auth/verify-otp` | Verify the signup OTP before password entry |
| Auth | `POST /api/auth/signup` | Create a Donor or pending-approval NGO account |
| Auth | `POST /api/auth/login` | Authenticate user (blocks unapproved NGOs & blocked users) |
| Donations | `POST /api/donations` | Create donation & auto-assign nearest online NGO within 50 km |
| Donations | `GET /api/donations` | Fetch active pending donations assigned to an NGO |
| Donations | `PUT /api/donations/:id` | Accept, reject (waterfall reassign), or complete before `timeLimit` |
| Donations | `PUT /api/donations/:id/edit` | Edit a pending donation |
| Donations | `DELETE /api/donations/:id` | Delete a pending donation |
| Donations | `GET /api/donations/history` | Fetch donor or NGO donation history |
| Users | `GET /api/users/:id` | Fetch user profile (excluding password) |
| Users | `PUT /api/users/:id` | Update name, phone, and profile picture |
| Users | `PUT /api/users/:id/location` | Update NGO headquarters `[lng, lat]` coordinates |
| Users | `PUT /api/users/:id/status` | Toggle NGO online/offline dispatch availability |
| Admin / Public | `GET /api/public/ngos` | List approved, unblocked NGOs for landing coverage map |
| Admin | `GET /api/admin/stats` | Get approved NGO count, pending NGO count, and donation count |
| Admin | `GET /api/admin/ngos` | List NGOs sorted with pending approvals first |
| Admin | `PUT /api/admin/ngos/:id/approve` | Approve an NGO account and send approval email |
| Admin | `PUT /api/admin/ngos/:id/toggle-block` | Block or unblock an NGO account |
| Admin | `DELETE /api/admin/ngos/:id` | Delete an NGO account |
| Admin | `POST /api/admin/add-admin` | Create a new administrator account |
