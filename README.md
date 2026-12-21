# Fluxurious Tech — Team Portal (MERN Kanban)

A full **MERN** (MongoDB · Express · React · Node) app to track your employees and their work on a drag-and-drop Kanban board.

## Features
- 🔐 Login with JWT auth (admin + employee roles)
- 📋 Kanban board: To Do → In Progress → Review → Done (drag & drop)
- 👥 Employee management (add / edit / remove, admin only)
- 🎯 Assign tasks to employees, set priority, due date, tags
- 🔎 Filter the board by employee
- 📊 Per-employee task + completion counts

## Project structure
```
portal/
  server/   → Node + Express + MongoDB API
  client/   → React (Vite) frontend
```

## 1. Set up MongoDB
Pick ONE:

**Option A — MongoDB Atlas (recommended, free, cloud):**
1. Create a free cluster at https://www.mongodb.com/atlas
2. Create a database user + allow your IP (or 0.0.0.0/0 for testing)
3. Copy the connection string and paste it into `server/.env` as `MONGO_URI`
   (add `/flux_portal` as the DB name before the `?`)

**Option B — Local MongoDB:**
Install MongoDB Community Server, then keep the default
`MONGO_URI=mongodb://127.0.0.1:27017/flux_portal`

## 2. Run the backend
```bash
cd portal/server
npm install
npm run seed      # creates the admin + sample data (run once)
npm run dev       # starts API on http://localhost:5000
```

## 3. Run the frontend
```bash
cd portal/client
npm install
npm run dev       # opens http://localhost:5173
```

## 4. Log in
- **Admin:** admin@fluxurioustech.com / flux@admin123
- **Sample employees:** riya@ / arjun@ / sana@ fluxurioustech.com — password `flux1234`

(Change these in `server/.env` before seeding, and update the admin password after first login.)

## Deploying to portal.fluxurioustech.com
- Backend → Render / Railway (Node service) with the same env vars
- Frontend → Vercel / Netlify, set `VITE_API_URL` to your deployed API URL
- Point the `portal` CNAME in GoDaddy at the frontend host
