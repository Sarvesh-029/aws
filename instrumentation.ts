/**
 * Next.js instrumentation hook — runs once at server startup.
 * Used to validate LLM configuration early and log actionable warnings.
 *
 * @see https://nextjs.org/docs/app/building-your-application/optimizing/instrumentation
 */
export async function register() {
  // Only run on the Node.js server runtime (not edge, not client)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateLlmConfig } = await import("@/lib/llm_client");
    await validateLlmConfig();
  }
}
