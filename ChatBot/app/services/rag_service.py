"""Knowledge base retrieval for policy and help questions.

Answers come only from the documents the admin uploaded to the Knowledge Base in the admin
dashboard (indexed by the Spring Boot backend). Nothing about shipping, returns, payments or
prices is written here: if the documents do not cover a question, the assistant says so and the
question appears under "Unanswered Qs" for the team to follow up.

The backend returns overlapping text windows. From those we keep whole sentences that contain the
question's key words, so the reply quotes the document rather than a random slice of it.
"""
import re
from typing import List, Dict, Any, Tuple

import httpx

from app.core.config import settings
from app.core.logging import logger
from app.schemas.chat import SourceCitation

# Share of the question's key words a sentence must cover before we answer from it.
MIN_COVERAGE = 0.6
MAX_SENTENCES = 3

STOPWORDS = {
    "a", "an", "the", "and", "or", "but", "if", "of", "to", "in", "on", "at", "for", "from", "by", "with",
    "about", "as", "into", "is", "are", "was", "were", "be", "been", "being", "am", "do", "does", "did",
    "doing", "have", "has", "had", "can", "could", "will", "would", "shall", "should", "may", "might",
    "must", "i", "me", "my", "we", "our", "you", "your", "it", "its", "they", "them", "their", "this",
    "that", "these", "those", "what", "which", "who", "whom", "when", "where", "why", "how", "there",
    "here", "any", "some", "all", "much", "many", "long", "take", "takes", "get", "gets", "got", "tell",
    "know", "want", "need", "please", "hi", "hello", "hey", "thanks", "thank", "nova", "store", "shop",
    "policy", "policies", "info", "information", "details", "like", "also", "just", "still", "yet", "not",
    "no", "yes", "so", "than", "then", "too", "very", "via", "per", "us", "one", "item", "items", "product",
    "products", "order", "orders",
}

# Words customers use interchangeably with the documents' wording.
SYNONYMS = {
    "deliver": {"ship", "dispatch", "courier"},
    "ship": {"deliver", "dispatch", "courier"},
    "return": {"refund", "exchange"},
    "refund": {"return"},
    "exchange": {"return"},
    "cod": {"cash"},
    "cash": {"cod"},
    "contact": {"support", "email", "phone"},
    "support": {"contact", "email", "phone"},
    "cancel": {"cancellation"},
    "cancellation": {"cancel"},
    "fee": {"charge", "cost"},
    "charge": {"fee", "cost"},
    "cost": {"charge", "fee", "price"},
    "free": {"threshold"},
    "size": {"fit", "measurement"},
    "fit": {"size"},
    "wash": {"care", "clean"},
    "care": {"wash"},
    "pay": {"payment", "upi", "card"},
    "payment": {"pay", "upi", "card"},
}

BOILERPLATE = re.compile(
    r"(KNOWLEDGE BASE NOTICE|RETRIEVAL BOUNDARIES|DOCUMENT ID|GROUNDING:|CLASSIFICATION:|"
    r"authoritative policy reference|grounding our store AI|PostgreSQL|RAG |governed by active store settings|"
    r"Priority \d|Tier \d|escalation tiers|we stand behind|intent matching|natural language phrasing|chatbot must|knowledge base)",
    re.IGNORECASE,
)
UNFILLED = re.compile(r"\[[A-Z][A-Z0-9_]{2,}\]")


def _stem(word: str) -> str:
    w = word.lower()
    for suffix in ("ations", "ation", "ments", "ment", "ings", "ing", "ies", "ed", "es", "s"):
        if len(w) > len(suffix) + 2 and w.endswith(suffix):
            w = w[: -len(suffix)] + ("y" if suffix == "ies" else "")
            break
    return {"delivery": "deliver", "shipping": "ship", "shipp": "ship", "returnable": "return",
            "refundable": "refund", "exchangeable": "exchange", "cancell": "cancel"}.get(w, w)


def _terms(text: str) -> List[str]:
    return [_stem(t) for t in re.findall(r"[a-zA-Z]{2,}", text or "") if t.lower() not in STOPWORDS]


def _title_from_filename(name: str) -> str:
    stem = re.sub(r"\.pdf$", "", name or "", flags=re.IGNORECASE)
    stem = re.sub(r"^\d+[-_ ]*", "", stem)
    words = re.split(r"[-_ ]+", stem)
    return " ".join(w.capitalize() for w in words if w) or "Store document"


def _sentences(passage: str) -> List[str]:
    """Whole sentences from a text window; the cut-off first and last fragments are dropped."""
    text = re.sub(r"\s+", " ", passage or "").strip()
    text = re.sub(r"\s*•\s*", ". ", text)
    text = re.sub(r"([.!?:])\s*\.\s", r"\1 ", text)
    # Keep only the answer part of FAQ lines.
    text = re.sub(r"\bQ:\s[^?]*\?\s*A:\s*", "", text)
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])", text)
    if len(parts) > 1 and not re.match(r"^[A-Z0-9\"'(]", parts[0]):
        parts = parts[1:]
    if parts and not re.search(r"[.!?)]$", parts[-1]):
        parts = parts[:-1]
    out = []
    for p in parts:
        p = p.strip()
        p = re.sub(r"^A:\s*", "", p)
        if len(p) < 25 or not re.match(r"^[A-Z0-9\"'(₹]", p) or BOILERPLATE.search(p) or UNFILLED.search(p) or "Q:" in p:
            continue
        words = re.findall(r"[A-Za-z]+", p)
        capitalised = sum(1 for w in words if w[0].isupper())
        if len(words) < 6 or capitalised / len(words) > 0.6:
            continue  # a heading or a list of names, not an answer
        out.append(p)
    return out


def _covered(query_terms: List[str], sentence: str) -> set:
    words = set(_terms(sentence))
    hit = set()
    for t in set(query_terms):
        if t in words or SYNONYMS.get(t, set()) & words:
            hit.add(t)
    return hit


class RAGService:
    """Retrieves passages from the admin-managed knowledge base via the Spring Boot API."""

    async def _fetch(self, query: str, top_k: int, terms: List[str]) -> List[Dict[str, Any]]:
        url = f"{settings.SPRING_BOOT_BASE_URL.rstrip('/')}/api/chat/knowledge/search"
        headers = {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "X-AI-Service-Key": settings.AI_SERVICE_API_KEY,
        }
        try:
            async with httpx.AsyncClient(timeout=settings.REQUEST_TIMEOUT_SECONDS) as client:
                res = await client.post(url, json={"query": query, "topK": top_k, "terms": terms}, headers=headers)
            if res.status_code != 200:
                logger.warning(f"Knowledge base search failed: {res.status_code}")
                return []
            return (res.json() or {}).get("data") or []
        except Exception as e:
            logger.error(f"Knowledge base search error: {e}")
            return []

    async def search_knowledge_base(self, query: str, top_k: int = 3) -> List[Dict[str, Any]]:
        """Returns the sentences that answer the question, best first, or [] if none do."""
        q_terms = _terms(query)
        if not q_terms:
            return []
        expanded = sorted({t for q in set(q_terms) for t in ({q} | SYNONYMS.get(q, set()))})
        passages = await self._fetch(query, 12, expanded)

        q_set = set(q_terms)
        scored: List[Tuple[float, int, Dict[str, Any]]] = []
        seen = set()
        order = 0
        for p in passages:
            name = p.get("documentName") or "Store document"
            for sentence in _sentences(p.get("content") or ""):
                key = sentence.lower()
                if key in seen:
                    continue
                seen.add(key)
                hit = _covered(q_terms, sentence)
                if not hit:
                    continue
                coverage = len(hit) / len(q_set)
                # Rank among sentences that cover the question: the document named after the
                # topic first, then sentences that state something concrete (a number, a price).
                doc_terms = set(_terms(name.replace("-", " ")))
                rank = coverage
                if any(t in doc_terms or SYNONYMS.get(t, set()) & doc_terms for t in q_set):
                    rank += 0.15
                if re.search(r"\d", sentence):
                    rank += 0.05
                if "chatbot" in name.lower():
                    rank -= 0.3  # describes the assistant itself, not the store
                order += 1
                scored.append((rank, -order, {
                    "title": _title_from_filename(name),
                    "document_name": name,
                    "page_number": p.get("pageNumber"),
                    "score": round(coverage, 2),
                    "coverage": coverage,
                    "content": sentence,
                }))

        scored.sort(key=lambda x: (x[0], x[1]), reverse=True)
        if not scored or scored[0][2]["coverage"] < MIN_COVERAGE or scored[0][0] < MIN_COVERAGE:
            return []
        best = scored[0][0]
        top_doc = scored[0][2]["document_name"]
        # Stay with the best document so the reply reads as one answer.
        return [d for r, _, d in scored
                if d["document_name"] == top_doc and r >= max(MIN_COVERAGE, best - 0.2)][:MAX_SENTENCES]

    def compose_answer(self, docs: List[Dict[str, Any]]) -> str:
        """Quotes the matching sentences and names the document they came from."""
        if not docs:
            return ""
        lines = [d["content"] for d in docs]
        first = docs[0]
        source = first["title"] + (f", page {first['page_number']}" if first.get("page_number") else "")
        return " ".join(lines) + f"\n\nSource: {source}"

    def extract_sources(self, docs: List[Dict[str, Any]]) -> List[SourceCitation]:
        """Structured citations for the chat UI and the admin conversation monitor."""
        citations = []
        unique = {}
        for doc in docs:
            unique.setdefault(doc["document_name"], doc)
        for doc in unique.values():
            snippet = doc["content"]
            citations.append(SourceCitation(
                title=doc["title"],
                document_name=doc["document_name"],
                page_number=doc.get("page_number"),
                snippet=snippet[:220] + ("…" if len(snippet) > 220 else "")
            ))
        return citations


rag_service = RAGService()
