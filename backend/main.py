import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import DateTime, Integer, String, Text, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

load_dotenv(Path(__file__).resolve().parent / ".env")

from agent import ensure_kb_collection, index_kb_article, triage_ticket  # noqa: E402

raw_db_url = os.getenv(
    "DATABASE_URL", "postgresql://support_user:support_password@localhost:5432/smart_support"
)
async_db_url = (
    raw_db_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    if raw_db_url.startswith("postgresql://")
    else raw_db_url
)

engine = create_async_engine(async_db_url, echo=False)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_email: Mapped[str] = mapped_column(String(255), index=True)
    subject: Mapped[str] = mapped_column(String(255))
    description: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(100), default="General")
    priority: Mapped[str] = mapped_column(String(50), default="Medium")
    status: Mapped[str] = mapped_column(String(50), default="Open")
    ai_suggested_reply: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


async def get_db():
    async with SessionLocal() as session:
        yield session


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_kb_collection()
    yield


app = FastAPI(title="Smart Support Backend", lifespan=lifespan)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "ALLOWED_ORIGINS", "http://localhost:3000,http://localhost:5173"
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class KBCreate(BaseModel):
    title: str
    department: str = "General"
    content: str


class TicketCreate(BaseModel):
    user_email: str
    subject: str
    description: str


class TicketStatusUpdate(BaseModel):
    status: str
    ai_suggested_reply: str | None = None


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/kb")
async def create_kb_article(payload: KBCreate):
    point_id = await index_kb_article(payload.title, payload.content, payload.department)
    return {"id": point_id, "status": "indexed"}


@app.post("/tickets")
async def create_ticket(payload: TicketCreate, db: AsyncSession = Depends(get_db)):
    triage = await triage_ticket(payload.subject, payload.description)
    ticket = Ticket(
        user_email=payload.user_email,
        subject=payload.subject,
        description=payload.description,
        category=triage["category"],
        priority=triage["priority"],
        ai_suggested_reply=triage["suggested_reply"],
    )
    db.add(ticket)
    await db.commit()
    await db.refresh(ticket)
    return ticket


@app.get("/tickets")
async def list_tickets(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Ticket).order_by(Ticket.created_at.desc()))
    return result.scalars().all()


@app.patch("/tickets/{ticket_id}")
async def update_ticket(
    ticket_id: int, payload: TicketStatusUpdate, db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Ticket).where(Ticket.id == ticket_id))
    ticket = result.scalar_one_or_none()
    if not ticket:
        raise HTTPException(status_code=404, detail="Ticket not found")
    ticket.status = payload.status
    if payload.ai_suggested_reply is not None:
        ticket.ai_suggested_reply = payload.ai_suggested_reply
    await db.commit()
    await db.refresh(ticket)
    return ticket