export function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <main className="max-w-md w-full rounded-xl border border-slate-800 bg-slate-900/60 p-8 text-center shadow-lg">
        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 border border-emerald-500/20 mb-4">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Responder Portal
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Responder Web App
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          React + TypeScript + Tailwind CSS skeleton is ready.
        </p>
      </main>
    </div>
  )
}

export default App
