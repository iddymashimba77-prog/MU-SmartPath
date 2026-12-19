export const LIBRARY_CATEGORY_ORDER = ['Past Papers','Textbooks','Researches','PowerPoint presentations','PDF Documents']
export function fmtBytes(n?: number) { if (!n && n !== 0) return '-'; if (n < 1024) return `${n} B`; if (n < 1024*1024) return `${(n/1024).toFixed(1)} KB`; return `${(n/(1024*1024)).toFixed(1)} MB` }
export function fmtDate(d?: string | null) { if (!d) return '-'; const dt = new Date(d); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleDateString() }
export function fmtDateTime(d?: string | null) { if (!d) return '-'; const dt = new Date(d); return Number.isNaN(dt.getTime()) ? d : dt.toLocaleString() }
export function statusTone(status: string) {
  switch (status) {
    case 'PUBLISHED': return 'bg-emerald-100 text-emerald-800'
    case 'APPROVED': return 'bg-blue-100 text-blue-800'
    case 'PENDING_APPROVAL': return 'bg-amber-100 text-amber-800'
    case 'REJECTED': return 'bg-rose-100 text-rose-800'
    case 'ARCHIVED': return 'bg-slate-200 text-slate-800'
    case 'UNPUBLISHED': return 'bg-orange-100 text-orange-800'
    default: return 'bg-slate-100 text-slate-700'
  }
}
export function filenameFromDisposition(value?: string | null, fallback='download') {
  if (!value) return fallback
  const m = /filename\*?=(?:UTF-8''|"?)([^";]+)/i.exec(value)
  if (!m) return fallback
  try { return decodeURIComponent(m[1].replace(/"/g,'').trim()) } catch { return m[1].replace(/"/g,'').trim() || fallback }
}
