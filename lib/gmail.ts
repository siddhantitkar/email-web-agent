export type GmailDraftParams = {
  to: string
  subject: string
  body: string
}

function base64UrlEncode(str: string): string {
  // Encode UTF-8 safe, then base64 -> base64url
  const base64 = btoa(unescape(encodeURIComponent(str)))
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

export function buildMimeMessage({ to, subject, body }: GmailDraftParams): string {
  const mime =
    `Content-Type: text/plain; charset="UTF-8"\r\n` +
    `MIME-Version: 1.0\r\n` +
    `Content-Transfer-Encoding: 7bit\r\n` +
    `to: ${to}\r\n` +
    `subject: ${subject}\r\n` +
    `\r\n` +
    `${body}\r\n`
  return base64UrlEncode(mime)
}

export async function gmailCreateDraft(
  accessToken: string,
  { to, subject, body }: GmailDraftParams,
): Promise<{ id: string } | null> {
  const raw = buildMimeMessage({ to, subject, body })
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message: { raw } }),
  })
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    console.log("[v0] Gmail API error:", res.status, text)
    throw new Error(`Gmail API responded ${res.status}`)
  }
  const data = await res.json()
  return { id: data?.id }
}
