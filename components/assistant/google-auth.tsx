"use client"

import Script from "next/script"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Button } from "@/components/ui/button"

declare global {
  interface Window {
    google?: any
  }
}

type Props = {
  onToken: (token: string) => void
}

const SCOPE = "https://www.googleapis.com/auth/gmail.compose"

export default function GoogleAuth({ onToken }: Props) {
  const [ready, setReady] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const tokenClientRef = useRef<any>(null)

  const clientId = useMemo(() => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID, [])

  const initTokenClient = useCallback(() => {
    if (!window.google) return
    if (!clientId) return
    tokenClientRef.current = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (resp: any) => {
        if (resp?.access_token) {
          setToken(resp.access_token)
          onToken(resp.access_token)
        }
      },
    })
    setReady(true)
  }, [clientId, onToken])

  useEffect(() => {
    if (window.google && clientId) {
      initTokenClient()
    }
  }, [clientId, initTokenClient])

  const getAccessToken = useCallback(() => {
    if (!tokenClientRef.current) return
    tokenClientRef.current.requestAccessToken({ prompt: token ? "" : "consent" })
  }, [token])

  return (
    <div className="flex items-center gap-3">
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => {
          // eslint-disable-next-line @typescript-eslint/no-floating-promises
          ;(async () => {
            initTokenClient()
          })()
        }}
      />
      <Button type="button" variant="outline" onClick={getAccessToken} disabled={!clientId}>
        {token ? "Reconnect Google" : "Connect Google"}
      </Button>
      <div className="text-xs text-muted-foreground">{clientId ? "Ready" : "Set NEXT_PUBLIC_GOOGLE_CLIENT_ID"}</div>
    </div>
  )
}
