import hashlib
import json
import math
import os
import uuid
from pathlib import Path
from dotenv import load_dotenv
from openai import AsyncOpenAI
from qdrant_client import AsyncQdrantClient, models

load_dotenv(Path(__file__).resolve().parent / ".env")

COLLECTION_NAME = "support_kb"
EMBEDDING_MODEL = "text-embedding-3-small"
CHAT_MODEL = "gpt-4o-mini"

api_key = (os.getenv("OPENAI_API_KEY") or "").strip()
USE_REAL_OPENAI = (
    bool(api_key)
    and api_key.startswith("sk-")
    and "REPLACE" not in api_key
    and "your-openai" not in api_key
    and not api_key.endswith("_KEY")
)

openai_client = AsyncOpenAI(api_key=api_key) if USE_REAL_OPENAI else None
qdrant_client = AsyncQdrantClient(url=os.getenv("QDRANT_URL", "http://localhost:6333"))


def _local_hash_embedding(text: str, dim: int = 1536) -> list[float]:
    vec = [0.0] * dim
    for token in text.lower().split():
        digest = hashlib.sha256(token.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


async def ensure_kb_collection() -> None:
    exists = await qdrant_client.collection_exists(COLLECTION_NAME)
    if not exists:
        await qdrant_client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=models.VectorParams(
                size=1536,
                distance=models.Distance.COSINE,
            ),
        )


async def embed_text(text: str) -> list[float]:
    if openai_client:
        try:
            response = await openai_client.embeddings.create(
                model=EMBEDDING_MODEL,
                input=text,
            )
            return response.data[0].embedding
        except Exception:
            pass
    return _local_hash_embedding(text)


async def index_kb_article(title: str, content: str, department: str = "General") -> str:
    vector = await embed_text(f"{title}\n{content}")
    point_id = str(uuid.uuid4())
    await qdrant_client.upsert(
        collection_name=COLLECTION_NAME,
        points=[
            models.PointStruct(
                id=point_id,
                vector=vector,
                payload={"title": title, "content": content, "department": department},
            )
        ],
    )
    return point_id


async def search_kb(query: str, limit: int = 3) -> list[dict]:
    vector = await embed_text(query)
    hits = await qdrant_client.query_points(
        collection_name=COLLECTION_NAME,
        query=vector,
        limit=limit,
    )
    return [hit.payload for hit in hits.points if hit.payload]


async def triage_ticket(subject: str, description: str) -> dict:
    matches = await search_kb(f"{subject}: {description}")
    context = "\n\n".join(
        [
            f"[{m.get('department', 'General')}] {m.get('title', '')}: {m.get('content', '')}"
            for m in matches
        ]
    )

    if openai_client:
        try:
            prompt = (
                "You are a support triage agent. Use the Knowledge Base articles below if helpful.\n"
                'Return strict JSON with keys: "category" (Billing, Technical, Account, General), '
                '"priority" (Low, Medium, High, Critical), and "suggested_reply".\n\n'
                f"Knowledge Base:\n{context or 'No matching knowledge base entries.'}\n\n"
                f"Ticket Subject: {subject}\n"
                f"Ticket Description: {description}"
            )
            response = await openai_client.chat.completions.create(
                model=CHAT_MODEL,
                response_format={"type": "json_object"},
                messages=[{"role": "user", "content": prompt}],
            )
            parsed = json.loads(response.choices[0].message.content)
            return {
                "category": parsed.get("category", "General"),
                "priority": parsed.get("priority", "Medium"),
                "suggested_reply": parsed.get("suggested_reply", ""),
            }
        except Exception:
            pass

    text = f"{subject} {description}".lower()
    if any(w in text for w in ["bill", "charge", "invoice", "refund", "card"]):
        category, priority = "Billing", "High"
    elif any(w in text for w in ["429", "api", "error", "webhook", "bug"]):
        category, priority = "Technical", "High"
    elif any(w in text for w in ["password", "login", "lockout", "account"]):
        category, priority = "Account", "Medium"
    else:
        category, priority = "General", "Medium"

    top_kb = matches[0]["content"] if matches else "Our support team is reviewing your request."
    return {
        "category": category,
        "priority": priority,
        "suggested_reply": f"Thanks for reaching out about '{subject}'. {top_kb}",
    }