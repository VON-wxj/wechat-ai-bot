import OpenAI from "openai";
import "dotenv/config";

const client = new OpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com",
});

export async function getAiReply(
  userMessage: string,
  history: { role: "user" | "assistant"; content: string }[],
  model?: string,
  systemPrompt?: string
): Promise<string> {
  const prompt = systemPrompt || "你是一个友好的聊天助手。";
  const modelName = model || "doubao-seed-2-0-lite-260215";

  const resp = await client.chat.completions.create({
    model: modelName,
    messages: [
      { role: "system", content: prompt },
      ...history,
      { role: "user", content: userMessage },
    ],
    max_tokens: 100,
    temperature: 0.8,
  });

  return resp.choices[0]?.message?.content || "（我暂时不知道说什么...）";
}
