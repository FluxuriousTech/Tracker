# Deploying the Fluxurious Portal

This is a single-service MERN app: the Express server serves the built React app,
so you deploy **one** web service. Database is MongoDB Atlas (already set up).

## Deploy on Render (free)

1. Go to https://render.com → sign in with GitHub.
2. **New +** → **Web Service** → connect the repo `FluxuriousTech/Tracker`.
3. Render auto-detects `render.yaml`. If asked manually, use:
   - **Runtime:** Node
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
   - **Health check path:** `/api/health`
4. Add **Environment Variables**:
   - `NODE_ENV` = `production`
   - `MONGO_URI` = your Atlas connection string (with `/flux_portal` db name)
   - `JWT_SECRET` = any long random string
   (Render provides `PORT` automatically.)
5. Click **Create Web Service**. First build takes a few minutes.
6. Your app is live at `https://fluxurious-portal.onrender.com`.

## MongoDB Atlas
In Atlas → **Network Access**, ensure **0.0.0.0/0** (Allow from anywhere) is added,
so Render can connect.

## Custom domain: portal.fluxurioustech.com
1. In Render → your service → **Settings → Custom Domains → Add** `portal.fluxurioustech.com`.
2. Render shows a target like `fluxurious-portal.onrender.com`.
3. In **GoDaddy** → DNS for `fluxurioustech.com` → add a record:
   - Type: **CNAME**, Name: `portal`, Value: the Render target, TTL: 1 hour.
4. Wait a few minutes; Render auto-issues HTTPS.

## Notes
- The data already in Atlas (admin + teams + tasks) carries over — no seeding needed.
- To create fresh data on an empty DB: `npm run seed`.
- Change the admin password after first login; rotate the Atlas password too.
