
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI

from app.routes import guests, rsvp, seating

app = FastAPI(title="Wedding Seating API")
app.include_router(guests.router)
app.include_router(seating.router)
app.include_router(rsvp.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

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
