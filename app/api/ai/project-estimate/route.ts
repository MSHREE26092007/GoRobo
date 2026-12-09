import { NextRequest } from "next/server"
import { z } from "zod"
import { generateProjectEstimate } from "@/lib/project-estimate"
import { getAuthenticatedSession } from "@/lib/auth-server"
import { isZohoCrmConfigured, syncLeadToZohoCrm } from "@/lib/zoho-crm"
import { guardApiRequest } from "@/lib/api-guard"
import { handleCorsPreflight, jsonWithCors } from "@/lib/cors"
import { formatZodError, sanitizePromptInput } from "@/lib/validation"

const projectEstimateBodySchema = z
  .object({
    projectTitle: z.string().trim().max(1500).optional(),
    description: z.string().trim().max(1500).optional(),
    prompt: z.string().trim().max(1500).optional(),
  })
  .refine(
    (v) =>
      Boolean(
        (v.projectTitle && v.projectTitle.length >= 3) ||
          (v.description && v.description.length >= 3) ||
          (v.prompt && v.prompt.length >= 3)
      ),
    { message: "Project title or description (at least 3 characters) is required" }
  )

export async function OPTIONS(req: NextRequest) {
  return handleCorsPreflight(req, "POST, OPTIONS")
}

export async function POST(req: NextRequest) {
  const session = await getAuthenticatedSession(req)

  const blocked = await guardApiRequest(
    req,
    {
      prefix: "ai-project-estimate",
      maxRequests: 10,
      windowMs: 60_000,
    },
    session.userId || undefined
  )
  if (blocked) return blocked

  // Enforce authentication so unauthenticated bots cannot drain AI inference & image credits
  if (!session.authenticated) {
    return jsonWithCors(
      req,
      {
        success: false,
        requireAuth: true,
        error: "Please sign in with Google or Phone OTP to generate AI project estimates and concept renders.",
      },
      { status: 401 }
    )
  }

  try {
    const rawBody = await req.json().catch(() => null)
    const parsed = projectEstimateBodySchema.safeParse(rawBody)

    if (!parsed.success) {
      return jsonWithCors(
        req,
        { success: false, error: formatZodError(parsed.error) },
        { status: 400 }
      )
    }

    const rawInput =
      parsed.data.projectTitle ||
      parsed.data.description ||
      parsed.data.prompt ||
      ""
    const safeInput = sanitizePromptInput(rawInput, 1500)

    if (safeInput.length < 3) {
      return jsonWithCors(
        req,
        { success: false, error: "Project title or description must be at least 3 characters" },
        { status: 400 }
      )
    }

    // Never accept client-supplied API keys — server uses verified server-only GEMINI_API_KEY
    const result = await generateProjectEstimate(safeInput)

    if (isZohoCrmConfigured() && (session.email || session.phone)) {
      const est = result as { totalEstimateInr?: number; projectTitle?: string }
      await syncLeadToZohoCrm({
        name: session.email ? session.email.split("@")[0] : session.phone || "Go RoBo Maker",
        email: session.email || undefined,
        phone: session.phone || undefined,
        source: "AI Project Estimator",
        subject: est?.projectTitle || "AI Project Estimation Request",
        message: safeInput,
        estimatedAmount: typeof est?.totalEstimateInr === "number" ? est.totalEstimateInr : undefined,
      }).catch(() => {})
    }

    return jsonWithCors(req, result)
  } catch (err: unknown) {
    console.error("[project-estimate] Unhandled error:", err)
    return jsonWithCors(
      req,
      { success: false, error: "Failed to generate project estimate" },
      { status: 500 }
    )
  }
}
