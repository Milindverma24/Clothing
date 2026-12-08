from app.services.rag_service import rag_service
from app.schemas.tool import ToolResult

# Shown when the knowledge base has nothing on the question. The turn is stored with
# INSUFFICIENT_KNOWLEDGE_CONTEXT so it is listed under "Unanswered Qs" in the admin dashboard.
NOT_IN_KNOWLEDGE_BASE = (
    "I couldn't find that information in our store documents, so I don't want to guess. "
    "I've passed your question to the Nova support team. Their reply will appear here in this chat."
)


async def search_knowledge_base(query: str, **kwargs) -> ToolResult:
    """Searches the store's knowledge base documents (policies, guides, FAQs)."""
    try:
        docs = await rag_service.search_knowledge_base(query, top_k=3)
        if docs:
            citations = rag_service.extract_sources(docs)
            answer = rag_service.compose_answer(docs)
            return ToolResult(
                success=True,
                tool_name="search_knowledge_base",
                status="COMPLETED",
                data={
                    "content": answer,
                    "sources": [c.model_dump() for c in citations]
                },
                message=answer
            )
        return ToolResult(
            success=False,
            tool_name="search_knowledge_base",
            status="FAILED",
            error="INSUFFICIENT_KNOWLEDGE_CONTEXT",
            message=NOT_IN_KNOWLEDGE_BASE
        )
    except Exception as e:
        return ToolResult(
            success=False,
            tool_name="search_knowledge_base",
            status="FAILED",
            error="RAG_RETRIEVAL_FAILED",
            message=NOT_IN_KNOWLEDGE_BASE
        )
