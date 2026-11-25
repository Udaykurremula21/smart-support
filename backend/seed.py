import asyncio
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent / ".env")

from agent import ensure_kb_collection, index_kb_article, triage_ticket  # noqa: E402
from main import Base, SessionLocal, Ticket, engine  # noqa: E402

SAMPLE_KB = [
    {
        "title": "Password Reset & Account Lockout",
        "department": "Account",
        "content": "Users locked out after 5 failed attempts can reset passwords via /auth/forgot-password or wait 15 minutes for automatic unlock.",
    },
    {
        "title": "Duplicate Invoice or Billing Refund",
        "department": "Billing",
        "content": "If a customer is billed twice on the same invoice cycle, verify the payment gateway reference ID and issue a credit or refund within 3-5 business days.",
    },
    {
        "title": "API Rate Limit (HTTP 429) Troubleshooting",
        "department": "Technical",
        "content": "HTTP 429 indicates burst limits exceeded. Implement exponential backoff with jitter and cache repeated read queries.",
    },
]

SAMPLE_TICKETS = [
    {
        "user_email": "alice@example.com",
        "subject": "Charged twice for monthly subscription",
        "description": "My card was debited twice on the same day for my Pro plan invoice.",
    },
    {
        "user_email": "bob@example.com",
        "subject": "Getting 429 errors on webhook calls",
        "description": "Our integration started returning 429 too many requests during peak traffic.",
    },
]


async def run_seed():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_kb_collection()

    for doc in SAMPLE_KB:
        point_id = await index_kb_article(doc["title"], doc["content"], doc["department"])
        print(f"Indexed KB: {doc['title']} -> {point_id}")

    async with SessionLocal() as db:
        for item in SAMPLE_TICKETS:
            triage = await triage_ticket(item["subject"], item["description"])
            ticket = Ticket(
                user_email=item["user_email"],
                subject=item["subject"],
                description=item["description"],
                category=triage["category"],
                priority=triage["priority"],
                ai_suggested_reply=triage["suggested_reply"],
            )
            db.add(ticket)
            await db.commit()
            await db.refresh(ticket)
            print(f"Created Ticket #{ticket.id} [{ticket.category} | {ticket.priority}]")


if __name__ == "__main__":
    asyncio.run(run_seed())