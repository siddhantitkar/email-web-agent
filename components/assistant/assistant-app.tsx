"use client"

import { useCallback, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"
import GoogleAuth from "./google-auth"
import { gmailCreateDraft } from "@/lib/gmail"
import { speak, speechToText } from "@/lib/speech"

type ParsedCommand =
  | { type: "google_search"; query: string }
  | { type: "gmail_draft"; to: string; subject?: string; body?: string }
  | { type: "speak"; text: string }

export default function AssistantApp() {
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [input, setInput] = useState("")
  const [isListening, setIsListening] = useState(false)
  const [isRunning, setIsRunning] = useState(false)
  const [logs, setLogs] = useState<string[]>([])
  const inputRef = useRef<HTMLTextAreaElement | null>(null)

  const addLog = useCallback((line: string) => {
    setLogs((prev) => [line, ...prev].slice(0, 50))
    // Debug for v0 logs
    console.log("[v0] Log:", line)
  }, [])

  const canGmail = useMemo(() => Boolean(accessToken), [accessToken])

  async function onParse(text: string): Promise<ParsedCommand | null> {
    const payload = { input: text }
    const res = await fetch("/api/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    if (!res.ok) {
      const msg = `Parser error: ${res.status}`
      addLog(msg)
      return null
    }
    const data = await res.json()
    return data?.command ?? null
  }

  async function executeCommand(cmd: ParsedCommand) {
    switch (cmd.type) {
      case "google_search": {
        const url = `https://www.google.com/search?q=${encodeURIComponent(cmd.query)}`
        addLog(`Opening Google search: ${cmd.query}`)
        window.open(url, "_blank", "noopener,noreferrer")
        speak(`Searching Google for ${cmd.query}`)
        break
      }
      case "gmail_draft": {
        if (!accessToken) {
          addLog("Gmail not connected. Please connect Google first.")
          speak("Please connect your Google account to draft emails.")
          break
        }
        const to = cmd.to
        const subject = cmd.subject || "No subject"
        const body = cmd.body || ""
        addLog(`Creating Gmail draft to ${to} with subject "${subject}"`)
        try {
          const draft = await gmailCreateDraft(accessToken, { to, subject, body })
          addLog(`Draft created: ${draft?.id || "unknown id"}`)
          speak("Your Gmail draft has been created.")
        } catch (e: any) {
          addLog(`Gmail draft failed: ${e?.message || String(e)}`)
          speak("I could not create the Gmail draft.")
        }
        break
      }
      case "speak": {
        addLog(`Speaking: ${cmd.text}`)
        speak(cmd.text)
        break
      }
      default:
        addLog("Unknown command.")
    }
  }

  const handleSubmit = useCallback(async () => {
    if (!input.trim()) return
    setIsRunning(true)
    addLog(`You: ${input.trim()}`)
    try {
      const cmd = await onParse(input.trim())
      if (!cmd) {
        addLog("Could not parse your command.")
        speak("Sorry, I could not understand.")
        return
      }
      addLog(`Command: ${cmd.type}`)
      await executeCommand(cmd)
    } finally {
      setIsRunning(false)
    }
  }, [input, addLog])

  const handleMic = useCallback(async () => {
    if (isListening) return
    setIsListening(true)
    addLog("Listening...")
    try {
      const text = await speechToText()
      if (text) {
        addLog(`Heard: ${text}`)
        setInput(text)
        // Auto-submit after capture for convenience
        setTimeout(() => {
          void handleSubmit()
        }, 50)
      } else {
        addLog("No speech detected.")
      }
    } catch (e: any) {
      addLog(`Mic error: ${e?.message || String(e)}`)
    } finally {
      setIsListening(false)
    }
  }, [isListening, handleSubmit, addLog])

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-pretty">Connect Services</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <GoogleAuth
            onToken={(t) => {
              setAccessToken(t)
              addLog("Google connected. Gmail scope granted.")
            }}
          />
          <div className="text-xs text-muted-foreground">
            Gmail drafts require Google access. Model parsing uses server-side AI (Groq).
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-pretty">Command</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={'e.g. "Draft an email to John about the AI project" or "Search Google for latest AI news"'}
            className="min-h-24"
          />
          <div className={cn("flex items-center gap-2")}>
            <Button variant="default" disabled={isRunning || !input.trim()} onClick={handleSubmit}>
              {isRunning ? "Working..." : "Run"}
            </Button>
            <Button
              type="button"
              variant={isListening ? "secondary" : "outline"}
              onClick={handleMic}
              disabled={isRunning}
            >
              {isListening ? "Listening..." : "🎤 Speak"}
            </Button>
            <div className="ml-auto text-xs text-muted-foreground">
              {canGmail ? "Gmail: Connected" : "Gmail: Not connected"}
            </div>
          </div>
          <div className="text-xs text-muted-foreground">
            Tip: Say {'"create a gmail draft to alice@example.com, subject weekly update, body here are the notes"'}. Or{" "}
            {'"search google for rust async patterns"'}.
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-pretty">Activity</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1 text-sm">
            {logs.length === 0 ? (
              <li className="text-muted-foreground">No activity yet.</li>
            ) : (
              logs.map((l, i) => (
                <li key={i} className="text-pretty">
                  {l}
                </li>
              ))
            )}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
