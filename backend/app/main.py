import os
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from mangum import Mangum
try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
except ImportError:
    pass

from app.routes.auth import router as auth_router
from app.routes.events import router as events_router
from app.routes.layouts import router as layouts_router

from app.routes import guests, rsvp, seating

app = FastAPI(title="Wedding Seating API")

# CORS: FRONTEND_URL can be comma-separated, e.g.
# "https://main.xxxxx.amplifyapp.com,http://localhost:5173"
origins = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
}
for url in os.getenv("FRONTEND_URL", "").split(","):
    if url.strip():
        origins.add(url.strip().rstrip("/"))

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(events_router)
app.include_router(guests.router)
app.include_router(seating.router)
app.include_router(rsvp.router)
from app.routes.seating import lambda_router as seating_lambda_router
app.include_router(seating_lambda_router)

app.include_router(layouts_router)

@app.get("/")
def home():
    return {"message": "Welcome to Samanvaya API!", "status": "running"}


@app.get("/health")
def health():
    return {"status": "healthy", "project": "Samanvaya"}


handler = Mangum(app, lifespan="off")