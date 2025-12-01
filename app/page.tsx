import AssistantApp from "@/components/assistant/assistant-app"

export default function Page() {
  return (
    <main className="min-h-dvh p-6 md:p-10">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        <header className="space-y-2">
          <h1 className="text-3xl font-semibold text-pretty">AI Personal Assistant</h1>
          <p className="text-sm text-muted-foreground">
            Speak or type commands. Try: {'"Draft an email to John about the AI project"'} or{" "}
            {'"Search Google for latest AI news"'}.
          </p>
        </header>
        <AssistantApp />
      </div>
    </main>
  )
}
