import { google } from "googleapis";
import { type NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";
import quotedPrintable from "quoted-printable";
/** ---------------------------
 * 1. ZOD COMMAND SCHEMA
 * --------------------------*/
const CommandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("google_search"),
    query: z.string().min(1),
  }),
  z.object({
    type: z.literal("gmail_draft"),
    to: z.string().min(1),
    subject: z.string().optional(),
    body: z.string().optional(),
  }),
  z.object({
    type: z.literal("gmail_search"),
    query: z.string().min(1),
  }),
  z.object({
    type: z.literal("speak"),
    text: z.string().min(1),
  }),
]);

/** ---------------------------
 * 2. Gmail Search Helper
 * --------------------------*/

function getPlainTextBody(part: any): string | null {
  if (!part) return null;

  // If this part has a body with data
  if (part.body?.data && part.mimeType === "text/plain") {
    const encoding = part.headers?.find((h: any) => h.name.toLowerCase() === "content-transfer-encoding")?.value;
    let data = part.body.data;

    // Decode base64url if Gmail used base64
    if (encoding === "base64") {
      const buff = Buffer.from(data, "base64");
      return buff.toString("utf-8");
    }

    // Decode quoted-printable
      const decoded = quotedPrintable.decode(data);
      return decoded;

  }
  if (part.parts && part.parts.length) {
    for (const p of part.parts) {
      const result = getPlainTextBody(p);
      if (result) return result;
    }
  }

  return null;
}
export async function gmailSearch(query: string) {
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID!,
    process.env.GOOGLE_CLIENT_SECRET!,
    process.env.GOOGLE_REDIRECT_URI!
  );

  // You MUST still keep refresh_token server side. Never send to browser.
  auth.setCredentials({
    refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
  });

  const gmail = google.gmail({ version: "v1", auth });

  try {
    const response = await gmail.users.messages.list({
      userId: "me",
      q: query,
      maxResults: 5,
    });

    const messages = response.data.messages || [];

    // console.log(`Gmail Search found ${JSON.stringify(messages[0])} messages for query: "${query}"`);

    if (messages.length === 0) {
      return { found: false, messages: [] };
    }

    const results = [];

    for (const msg of messages) {
      const detailed = await gmail.users.messages.get({
        userId: "me",
        id: msg.id!,
        format: "full",
      });
      results.push(detailed.data);
    }

    console.log(`Gmail Search retrieved ${getPlainTextBody(results[0].payload)} messages for query: "${query}"`);

    return {
      found: true,
      count: results.length,
      messages: results,
    };
  } catch (err) {
    console.error("Gmail Search Error:", err);
    return { error: true, details: err };
  }
}

/** ---------------------------
 * 3. MAIN API ROUTE
 * --------------------------*/
export async function POST(req: NextRequest) {
  try {
    const { input } = await req.json();

    if (!input || typeof input !== "string") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    const systemPrompt = `
You are a command parser.

Valid command types ONLY:
- google_search
- gmail_search
- gmail_draft
- speak

If the user asks to create/write/draft/compose any mail,
you MUST output type = "gmail_draft".
NEVER output email_draft or email or draft.
`.trim();

    const { text } = await generateText({
      model: groq(process.env.GROQ_MODEL || "llama-3.3-70b-versatile"),
      system: systemPrompt,
      prompt: `User: ${input}\nReturn ONLY the JSON object.`,
      temperature: 0,
      maxOutputTokens: 256,
    });

    console.log("[v0] Parser Output:", text);

    let parsed;

    try {
      parsed = JSON.parse(text.trim());

      if (parsed.action && !parsed.type) {
        parsed.type = parsed.action;
        delete parsed.action;
      }
    } catch (err) {
      return NextResponse.json(
        { error: "Invalid JSON from LLM" },
        { status: 500 }
      );
    }

    const result = CommandSchema.safeParse(parsed);

    if (!result.success) {
      console.error("[v0] Schema Error:", result.error.issues);
      return NextResponse.json(
        { error: "Schema validation failed" },
        { status: 400 }
      );
    }

    const command = result.data;

    /** ---------------------------
     * HANDLE GMAIL SEARCH
     * --------------------------*/
    if (command.type === "gmail_search") {
      console.log("Executing Gmail search:", command.query);

      const gmailResult = await gmailSearch(command.query);

      return NextResponse.json({
        command,
        gmail: gmailResult,
      });
    }

    return NextResponse.json({ command });
  } catch (e) {
    console.error("[v0] Error:", e);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
