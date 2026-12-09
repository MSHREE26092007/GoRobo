import { NextRequest } from "next/server"
import { getLiveProducts } from "@/lib/products-db"
import { rankProductsSemantically, detectConcepts } from "@/lib/semantic-search"
import { enhanceQueryWithGemini } from "@/lib/semantic-search-server"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, semanticSearchQuerySchema } from "@/lib/validation"

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "GET, POST, OPTIONS")
}

async function handleSearch(params: {
  req: NextRequest
  query: string
  category: string | null
  limit: number
  useAi: boolean
}) {
  const { req, query, category, limit, useAi } = params

  if (!query) {
    return jsonWithCors(
      req,
      {
        success: true,
        query: "",
        total: 0,
        results: [],
        detectedConcepts: [],
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120",
        },
      }
    )
  }

  const { items } = await getLiveProducts()

  let extraKeywords: string[] = []
  let interpretedIntent: string | undefined
  let aiExplanation: string | undefined
  let aiEnhanced = false

  // Only invoke paid Gemini intent expansion for authenticated sessions so bots cannot drain credits
  if (useAi) {
    const session = await getAuthenticatedSession(req)
    if (session.authenticated) {
      const enhanced = await enhanceQueryWithGemini(query)
      if (enhanced.expandedKeywords && enhanced.expandedKeywords.length > 0) {
        extraKeywords = enhanced.expandedKeywords
        interpretedIntent = enhanced.interpretedIntent
        aiExplanation = enhanced.aiExplanation
        aiEnhanced = true
      }
    }
  }

  const ranked = rankProductsSemantically(items, query, {
    categoryFilter: category,
    limit,
    extraKeywords,
    interpretedIntent,
  })

  const detected = detectConcepts(query).map((c) => c.label)

  return jsonWithCors(
    req,
    {
      success: true,
      query,
      interpretedIntent:
        interpretedIntent || (detected[0] ? `Looking for ${detected[0]}` : undefined),
      aiEnhanced,
      aiExplanation,
      detectedConcepts: detected,
      total: ranked.length,
      results: ranked.map((r) => ({
        ...r.item,
        score: r.score,
        matchReason: r.matchReason,
        matchedConcepts: r.matchedConcepts,
      })),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
      },
    }
  )
}

export async function GET(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "semantic-search-get",
    maxRequests: 45,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const { searchParams } = new URL(req.url)
    const parsed = semanticSearchQuerySchema.safeParse({
      q: searchParams.get("q") || "",
      category: searchParams.get("category") || "",
      ai: searchParams.get("ai") === "true" || searchParams.get("ai") === "1" ? "true" : "false",
      limit: searchParams.get("limit") || "40",
    })

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    return await handleSearch({
      req,
      query: parsed.data.q,
      category: parsed.data.category || null,
      limit: parsed.data.limit,
      useAi: parsed.data.ai === "true",
    })
  } catch (err: unknown) {
    console.error("[api/search/semantic] GET Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to perform semantic search" },
      { status: 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  const blocked = await guardApiRequest(req, {
    prefix: "semantic-search-post",
    maxRequests: 45,
    windowMs: 60_000,
  })
  if (blocked) return blocked

  try {
    const body = await req.json().catch(() => null)
    const parsed = semanticSearchQuerySchema.safeParse({
      q: body?.query || body?.q || body?.search || "",
      category: body?.category || "",
      ai: body?.ai === true || body?.ai === "true" ? "true" : "false",
      limit: body?.limit ?? 40,
    })

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    return await handleSearch({
      req,
      query: parsed.data.q,
      category: parsed.data.category || null,
      limit: parsed.data.limit,
      useAi: parsed.data.ai === "true",
    })
  } catch (err: unknown) {
    console.error("[api/search/semantic] POST Error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to perform semantic search" },
      { status: 500 }
    )
  }
}
