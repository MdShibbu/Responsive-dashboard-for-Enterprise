# StockPilot — Inventory & Order Management System

A full-stack, responsive inventory and order management system built for the Ethara assessment. It provides a clean operations dashboard for catalog, customer, order, and stock management.

## Highlights

- Product catalog with SKU uniqueness, non-negative stock validation, and inventory value reporting.
- Customer directory with unique email validation.
- Order placement with multiple items, computed totals, and stock decrementation.
- Atomic inventory handling: product rows are locked during order creation, preventing concurrent orders from overselling stock.
- Clear API errors for missing records, duplicate SKUs/emails, and insufficient stock.
- Responsive React interface designed for desktop and mobile operation.
- PostgreSQL persistence, environment-based configuration, Docker Compose, health endpoint, and automated API tests.

## Architecture

```text
React + Vite (Nginx, :8080) ──HTTP──> FastAPI (:8000) ──SQLAlchemy──> PostgreSQL
```

## Local setup with Docker (recommended)

**Prerequisites:** Docker Desktop with Docker Compose.

1. Copy `.env.example` to `.env` and set a strong `POSTGRES_PASSWORD`.
2. Start the stack:

   ```bash
   docker compose up --build
   ```

3. Open [http://localhost:8080](http://localhost:8080). Interactive API documentation is at [http://localhost:8000/docs](http://localhost:8000/docs), and health is at [http://localhost:8000/health](http://localhost:8000/health).

To stop it, run `docker compose down`. Add `-v` only when you intentionally want to remove the local database volume.

## Local development without Docker

### Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows PowerShell
pip install -r requirements-dev.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload
```

Set `DATABASE_URL` in `backend/.env` to a reachable PostgreSQL URL. The backend is served on `http://localhost:8000`.

### Frontend

```bash
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

## Verification

Run the API test suite:

```bash
cd backend
pytest -q
```

Tests cover order stock reduction, rejection of insufficient-stock orders, and the SKU/email uniqueness rules.

## API overview

| Resource | Endpoints |
| --- | --- |
| Products | `GET/POST /api/products`, `PUT/DELETE /api/products/{id}` |
| Customers | `GET/POST /api/customers`, `PUT/DELETE /api/customers/{id}` |
| Orders | `GET/POST /api/orders` |
| Dashboard | `GET /api/dashboard` |
| Service health | `GET /health` |

## Deployment

Deploy the frontend and API independently on a free static host such as Netlify and an API host such as Render, with a managed PostgreSQL database.

1. Create a managed PostgreSQL database and copy its connection URL.
2. Deploy `backend` as a Docker service. Set `DATABASE_URL` and `CORS_ORIGINS` (the exact frontend URL).
3. Deploy `frontend` with build command `npm run build` and publish directory `dist`. Set `VITE_API_URL` at build time to the public backend URL.
4. Update the API `CORS_ORIGINS` to include the deployed frontend domain, then check `<API_URL>/health` and the live UI.

The supplied `docker-compose.yml` can also be used to deploy all services together on a Docker-capable host. No credentials are committed; copy the example environment file and use platform-managed secrets.

### Free deployment path: Render + Netlify

The repository includes `render.yaml` and `netlify.toml` for this route.

1. In Render, create a **Blueprint** from this repository. It creates the API service and PostgreSQL database. Set `CORS_ORIGINS` to your final Netlify URL after the frontend is deployed.
2. In Netlify, import the same repository and select the `main` branch. The included `netlify.toml` builds `frontend` automatically. Set `VITE_API_URL` to the public Render API URL (for example, `https://stockpilot-api.onrender.com`) before deploying.
3. Copy the Netlify URL into `CORS_ORIGINS` in Render, redeploy the API, then verify `<render-url>/health` and the web interface.

Render provides the database URL in its standard `postgresql://...` format; the API automatically converts it to the SQLAlchemy/psycopg format it needs.

## Submission checklist

- [x] GitHub repository: [MdShibbu/Responsive-dashboard-for-Enterprise — assessment branch](https://github.com/MdShibbu/Responsive-dashboard-for-Enterprise/tree/codex/stockpilot-assignment)
- [ ] Add Docker image URL here (optional if using a registry): `<image URL>`
- [ ] Add frontend URL here: `<public frontend URL>`
- [ ] Add backend/API URL here: `<public backend URL>`

## Technology choices

- **Frontend:** React, Vite, responsive CSS
- **Backend:** FastAPI, Pydantic, SQLAlchemy
- **Database:** PostgreSQL
- **Packaging:** Docker and Docker Compose

## Project structure

```text
├── backend/       # FastAPI application and tests
├── frontend/      # React + Vite client
├── docker-compose.yml
└── .env.example   # Safe configuration template
```
