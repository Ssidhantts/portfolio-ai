import os
import time
from collections import defaultdict, deque

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel

from fit import check_fit
from prompts import STARTER_QUESTIONS, ChatReply, build_system_prompt

load_dotenv()
client = genai.Client(api_key=os.getenv("GOOGLE_API_KEY"))
MODEL = "gemini-3.5-flash-lite"

# Websites allowed to call this API (comma separated). Locally it is the React dev server.
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]

with open("profile.md", encoding="utf-8") as f:
    SYSTEM_PROMPT = build_system_prompt(f.read())

MAX_HISTORY = 11          # last 11 messages are enough for a short chat
MAX_MESSAGE_CHARS = 500   # stops very long messages

# Simple rate limit per visitor (IP address) so nobody can use up the free API quota
RATE_LIMIT = 15           # points per window
RATE_WINDOW = 60          # seconds
CHAT_COST = 1
FIT_COST = 3              # /fit makes more AI calls, so it costs more points
_hits = defaultdict(deque)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS + ["https://sidhant-ai-portfolio.onrender.com"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def is_rate_limited(request: Request, cost: int) -> bool:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
    now = time.time()
    hits = _hits[ip]
    while hits and now - hits[0] > RATE_WINDOW:
        hits.popleft()
    if len(hits) + cost > RATE_LIMIT:
        return True
    hits.extend([now] * cost)
    return False


class Message(BaseModel):
    role: str       # "user" or "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[Message]


class FitRequest(BaseModel):
    job_description: str


@app.get("/")
def home():
    return {"status": "portfolio ai is running"}


@app.get("/starters")
def starters():
    return {"starters": STARTER_QUESTIONS}


@app.post("/chat")
def chat(req: ChatRequest, request: Request):
    if is_rate_limited(request, CHAT_COST):
        return {
            "answer": "You are asking very quickly. Please wait a minute and try again.",
            "suggestions": [],
            "show_photo": False,
        }

    history = req.messages[-MAX_HISTORY:]
    while history and history[0].role != "user":   # Gemini history must start with a user message
        history = history[1:]

    if not history or history[-1].role != "user":
        return {"answer": "Please ask a question.", "suggestions": STARTER_QUESTIONS[:3], "show_photo": False}

    contents = [
        types.Content(
            role="user" if m.role == "user" else "model",
            parts=[types.Part(text=m.content[:MAX_MESSAGE_CHARS])],
        )
        for m in history
    ]

    try:
        response = client.models.generate_content(
            model=MODEL,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_PROMPT,
                response_mime_type="application/json",
                response_schema=ChatReply,
                temperature=0,
            ),
        )
        reply = response.parsed
    except Exception as e:
        print("LLM error:", e)
        reply = None

    if reply is None:
        return {
            "answer": "I'm a bit busy right now. Please try again in a moment.",
            "suggestions": STARTER_QUESTIONS[:3],
            "show_photo": False,
        }

    # Do not suggest a question the visitor has already asked
    asked = {m.content.strip().lower() for m in req.messages if m.role == "user"}
    suggestions = [s for s in reply.suggestions if s.strip().lower() not in asked][:3]
    if not suggestions:
        suggestions = [q for q in STARTER_QUESTIONS if q.lower() not in asked][:3]

    return {"answer": reply.answer, "suggestions": suggestions, "show_photo": reply.show_photo}


@app.post("/fit")
def fit(req: FitRequest, request: Request):
    if is_rate_limited(request, FIT_COST):
        return {"error": "Too many requests. Please wait a minute and try again."}
    return check_fit(req.job_description)
