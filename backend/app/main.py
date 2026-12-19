import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from app.routes.auth import router as auth_router
from app.routes.events import router as events_router
from app.routes.layouts import router as layouts_router

from app.routes import guests, rsvp, seating

app = FastAPI(title="Wedding Seating API")
app.include_router(guests.router)
app.include_router(seating.router)
app.include_router(rsvp.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(dict.fromkeys([
        os.getenv("FRONTEND_URL", "http://localhost:5173").rstrip("/"),
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ])),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(events_router)
app.include_router(layouts_router)

@app.get("/")
def home():
    return {
        "message": "Welcome to Samanvaya API!",
        "status": "running"
    }

@app.get("/health")
def health():
    return {
        "status": "healthy",
        "project": "Samanvaya"
    }
