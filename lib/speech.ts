export function speak(text: string) {
  try {
    if (typeof window === "undefined") return
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.rate = 1
    utterance.pitch = 1
    utterance.lang = "en-US"
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
  } catch (e) {
    // no-op
  }
}

export function speechToText(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return resolve("")
    const SR: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) {
      return reject(new Error("Speech recognition not supported in this browser."))
    }
    const rec = new SR()
    rec.lang = "en-US"
    rec.interimResults = false
    rec.maxAlternatives = 1
    let done = false

    rec.onresult = (event: any) => {
      if (done) return
      done = true
      const transcript = event?.results?.[0]?.[0]?.transcript || ""
      resolve(transcript)
      rec.stop()
    }
    rec.onerror = (event: any) => {
      if (done) return
      done = true
      reject(new Error(event?.error || "speech error"))
      rec.stop()
    }
    rec.onend = () => {
      if (!done) {
        done = true
        resolve("")
      }
    }
    rec.start()
  })
}
