import "server-only";

export async function groqJson(instructions: string, input: unknown, maxTokens: number, timeout: number) {
  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return null;
  const model = process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-20b";
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: JSON.stringify(input) },
      ],
      response_format: { type: "json_object" },
      max_completion_tokens: maxTokens,
      ...(model.startsWith("openai/gpt-oss-") ? { reasoning_effort: "low" } : {}),
    }),
  });
  if (!response.ok) throw new Error("Could not generate a draft.");
  const result = await response.json();
  const content = result.choices?.[0]?.message?.content;
  return typeof content === "string" ? JSON.parse(content) : null;
}
