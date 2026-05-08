import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

interface Prospect {
  name: string;
  company: string;
  context: string;
}

interface RequestBody {
  productDescription: string;
  prospects: Prospect[];
}

const SYSTEM_PROMPT = `You are an expert cold email copywriter. Write personalized, compelling email openers that feel genuine and specific — never generic. Each opener should be 2-3 sentences and reference something concrete about the prospect or their company. Never write subject lines or closings.`;

export async function POST(request: NextRequest) {
  let body: RequestBody;

  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { productDescription, prospects } = body;

  if (
    !productDescription?.trim() ||
    !Array.isArray(prospects) ||
    prospects.length === 0
  ) {
    return Response.json(
      { error: "productDescription and a non-empty prospects array are required." },
      { status: 400 }
    );
  }

  const prospectList = prospects
    .map(
      (p, i) =>
        `${i + 1}. Name: ${p.name} | Company: ${p.company} | Context: ${p.context}`
    )
    .join("\n");

  try {
    const message = await client.messages.create({
      model: "claude-opus-4-7",
      max_tokens: 2048,
      system: [
        {
          type: "text",
          text: SYSTEM_PROMPT,
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [
        {
          role: "user",
          content: `The sender is offering: ${productDescription}

Write a 2-3 sentence personalized cold email opener for each prospect below. Reference their specific context where relevant — be concrete, not generic.

Prospects:
${prospectList}

Return ONLY a JSON array with no markdown, no explanation:
[{"name": "Prospect Name", "opener": "Opener text."}, ...]`,
        },
      ],
    });

    const textBlock = message.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      return Response.json(
        { error: "Unexpected response from AI." },
        { status: 502 }
      );
    }

    const jsonMatch = textBlock.text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      return Response.json(
        { error: "Could not parse openers from AI response." },
        { status: 502 }
      );
    }

    const openers: Array<{ name: string; opener: string }> = JSON.parse(
      jsonMatch[0]
    );

    return Response.json({ openers });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return Response.json(
        { error: "Rate limit reached. Please wait a moment and try again." },
        { status: 429 }
      );
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return Response.json(
        { error: "API key is invalid or missing." },
        { status: 500 }
      );
    }
    if (error instanceof Anthropic.BadRequestError) {
      return Response.json(
        { error: "Invalid request to AI service." },
        { status: 400 }
      );
    }
    if (error instanceof Anthropic.APIError) {
      return Response.json(
        { error: "AI service error. Please try again." },
        { status: 502 }
      );
    }
    return Response.json({ error: "Internal server error." }, { status: 500 });
  }
}
