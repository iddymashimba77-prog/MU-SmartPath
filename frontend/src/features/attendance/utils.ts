export const SESSION_STATUSES = ['DRAFT','OPEN','COMPLETED','LOCKED','CANCELLED'] as const
export const SESSION_TYPES = ['LECTURE','TUTORIAL','PRACTICAL','SEMINAR','OTHER'] as const
export const RECORD_STATUSES = ['PRESENT','ABSENT','LATE','EXCUSED'] as const
export function fmtDate(d?: string | null) { if (!d) return '-'; const dt = new Date(d); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString() }
export function fmtTime(t?: string | null) { if (!t) return '-'; return t.slice(0,5) }
export function fmtDateTime(d?: string | null) { if (!d) return '-'; const dt = new Date(d); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleString() }
export function statusTone(status: string) {
  switch (status) {
    case 'OPEN': return 'bg-blue-100 text-blue-800'
    case 'COMPLETED': return 'bg-emerald-100 text-emerald-800'
    case 'LOCKED': return 'bg-slate-200 text-slate-800'
    case 'CANCELLED': return 'bg-rose-100 text-rose-800'
    case 'DRAFT': return 'bg-amber-100 text-amber-800'
    case 'PRESENT': return 'bg-emerald-100 text-emerald-800'
    case 'ABSENT': return 'bg-rose-100 text-rose-800'
    case 'LATE': return 'bg-amber-100 text-amber-800'
    case 'EXCUSED': return 'bg-sky-100 text-sky-800'
    default: return 'bg-slate-100 text-slate-700'
  }
}
export function canManage(status: string, isOwnerOrAdmin: boolean) { return isOwnerOrAdmin && status !== 'LOCKED' && status !== 'CANCELLED' }
