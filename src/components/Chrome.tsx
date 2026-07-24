import { BarChart3, CalendarDays, LayoutDashboard, MoonStar, Radio, Settings2 } from 'lucide-react'
import type { ReactNode } from 'react'
import type { SyncStatus } from '../lib/sync'

export type View = 'today' | 'plan' | 'calendar' | 'insights'

const nav = [
  { id: 'today' as const, label: 'Today', icon: LayoutDashboard },
  { id: 'plan' as const, label: 'Shift plan', icon: Settings2 },
  { id: 'calendar' as const, label: 'Calendar', icon: CalendarDays },
  { id: 'insights' as const, label: 'Insights', icon: BarChart3 },
]

export function Chrome({
  view,
  setView,
  syncStatus,
  children,
}: {
  view: View
  setView: (view: View) => void
  syncStatus: SyncStatus
  children: ReactNode
}) {
  const statusLabel = syncStatus === 'local-only' ? 'On device' : syncStatus === 'offline' ? 'Offline safe' : syncStatus
  return (
    <div className="min-h-dvh bg-ink noise lg:grid lg:grid-cols-[16rem_1fr]">
      <aside className="hidden border-r border-line bg-[#0d1114]/90 px-5 py-7 lg:flex lg:h-dvh lg:flex-col lg:sticky lg:top-0">
        <div className="flex items-center gap-3 px-2">
          <div className="grid size-10 place-items-center rounded-xl bg-mint text-ink"><MoonStar size={20} strokeWidth={2.4} /></div>
          <div><div className="text-lg font-semibold tracking-tight">Tempo</div><div className="eyebrow mt-1">Shift health</div></div>
        </div>
        <nav className="mt-10 space-y-2">
          {nav.map(({ id, label, icon: Icon }) => (
            <button key={id} onClick={() => setView(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${view === id ? 'bg-mint text-ink' : 'text-muted hover:bg-panel-2 hover:text-white'}`}>
              <Icon size={18} />{label}
            </button>
          ))}
        </nav>
        <div className="mt-auto card p-4">
          <div className="flex items-center gap-2 text-xs text-muted"><Radio size={14} className={syncStatus === 'syncing' ? 'animate-pulse text-mint' : ''} /> <span className="capitalize">{statusLabel}</span></div>
          <p className="mt-2 text-xs leading-relaxed text-[#68757e]">Every change is saved locally before sync.</p>
        </div>
      </aside>
      <main className="min-w-0 pb-24 lg:pb-8">
        <header className="safe-top flex items-center justify-between px-5 pb-4 lg:hidden">
          <div className="flex items-center gap-2.5"><div className="grid size-9 place-items-center rounded-xl bg-mint text-ink"><MoonStar size={18} /></div><span className="font-semibold">Tempo</span></div>
          <div className="flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-[11px] text-muted"><span className={`size-1.5 rounded-full ${syncStatus === 'offline' ? 'bg-[#f5bd4f]' : 'bg-mint'}`} />{statusLabel}</div>
        </header>
        {children}
      </main>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-50 grid grid-cols-4 border-t border-line bg-[#0d1114]/95 px-2 pt-2 backdrop-blur-xl lg:hidden">
        {nav.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setView(id)} className={`flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] ${view === id ? 'text-mint' : 'text-muted'}`}>
            <Icon size={20} strokeWidth={view === id ? 2.4 : 1.8} /><span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
