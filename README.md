# Smart Support Desk — AI-powered RAG helpdesk

A full-stack helpdesk that triages support tickets automatically and drafts grounded replies from a knowledge base, for a human agent to review and edit before sending.

## What it does

- Classifies each ticket by category and priority
- Retrieves relevant knowledge-base content with vector search
- Drafts a reply grounded in that content, returned as structured JSON
- Gives agents a queue to review and edit AI drafts, and customers a portal
- Indexes new knowledge-base content live

## Tech stack

Python · FastAPI · React · Tailwind · PostgreSQL · Qdrant · OpenAI API (embeddings) · Docker Compose

## How it works

1. A ticket arrives and is triaged for category and priority.
2. The ticket text is embedded and matched against the Qdrant knowledge-base index.
3. Retrieved context is passed to the LLM, which returns a structured draft reply grounded in that context.
4. An agent reviews/edits the draft in the React queue before it is sent.

## Run locally

Clone the repo, add your OpenAI API key in a local .env file (never commit it), then run docker compose up --build.

## What I'd improve next

- Evaluation set for triage accuracy and reply grounding
- Feedback loop from agent edits into retrieval/ranking
