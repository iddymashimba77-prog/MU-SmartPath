import { useMemo, useState } from 'react'
import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { EmptyState } from '@/components/ui/EmptyState'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { useClassGroupTimetable, useCancelTimetable, useCreateTimetable, useDeleteTimetable, useLecturerTimetable, useMyTimetable, usePublishTimetable, useTimetableList, useUnpublishTimetable, useUpdateTimetable } from '../hooks/useTimetable'
import type { TimetableEntry } from '../types'
import { conflictMessage, dayName, sortEntries } from '../utils'
import { TimetableFilters, type TimetableFilterValue } from '../components/TimetableFilters'
import { TimetableList } from '../components/TimetableList'
import { TimetableWeekView } from '../components/TimetableWeekView'
import { TimetableDayView } from '../components/TimetableDayView'
import { TimetableDetails } from '../components/TimetableDetails'
import { TimetableForm } from '../components/TimetableForm'
import { TimetableImportPanel } from '../components/TimetableImportPanel'

function Err({ error }: { error: unknown }) {
  if (!error) return null
  const api = toApiError(error)
  const conflicts = conflictMessage((api as any).fieldErrors) || conflictMessage((error as any)?.response?.data)
  return <div className="space-y-1" role="alert"><p className="text-sm text-danger">{api.message}</p>{conflicts ? <p className="text-xs text-danger">{conflicts}</p> : null}</div>
}

export function TimetablePage() {
  const { hasRole, user } = useAuth()
  const isStudent = hasRole('STUDENT'); const isLecturer = hasRole('LECTURER'); const isCR = hasRole('CR'); const isAdminOfficer = hasRole('ADMIN') || hasRole('OFFICER')
  const [mode, setMode] = useState<'my'|'lecturer'|'class'|'manage'>(isAdminOfficer ? 'manage' : isLecturer ? 'lecturer' : 'my')
  const [view, setView] = useState<'week'|'day'|'list'>('week')
  const [day, setDay] = useState(() => { const d = new Date().getDay(); return d === 0 ? 6 : d - 1 }) // Mon=0
  const [filters, setFilters] = useState<TimetableFilterValue>({})
  const [selected, setSelected] = useState<TimetableEntry | null>(null)
  const [editing, setEditing] = useState<TimetableEntry | null | 'new'>(null)

  const myQ = useMyTimetable(undefined, isStudent && mode === 'my')
  const lecQ = useLecturerTimetable(undefined, (isLecturer || isAdminOfficer) && mode === 'lecturer')
  const classId = user?.student_profile?.class_group ?? undefined
  const classQ = useClassGroupTimetable(classId, isCR && mode === 'class')
  const manageParams = useMemo(() => {
    const p: any = {}
    for (const k of ['academic_period','class_group','course','lecturer','status','session_type','is_published','day_of_week'] as const) { const v = (filters as any)[k]; if (v) p[k] = v }
    return Object.keys(p).length ? p : undefined
  }, [filters])
  const manageQ = useTimetableList(manageParams, isAdminOfficer && mode === 'manage')

  const active = mode === 'my' ? myQ : mode === 'lecturer' ? lecQ : mode === 'class' ? classQ : manageQ
  const entries = useMemo(() => {
    const raw = (active.data as any)?.results ?? active.data ?? []
    const q = (filters.q ?? '').trim().toLowerCase()
    const filtered = q ? raw.filter((e: TimetableEntry) => [e.course_code,e.course_name,e.lecturer_name,e.venue,e.class_group_code,e.session_type,e.status].some(v => String(v||'').toLowerCase().includes(q))) : raw
    return sortEntries(filtered)
  }, [active.data, filters.q])

  const createM = useCreateTimetable(); const updateM = useUpdateTimetable(); const delM = useDeleteTimetable(); const pubM = usePublishTimetable(); const unpubM = useUnpublishTimetable(); const cancelM = useCancelTimetable()
  const busy = createM.isPending || updateM.isPending || delM.isPending || pubM.isPending || unpubM.isPending || cancelM.isPending
  const canManage = isAdminOfficer || isLecturer
  const canCreate = isAdminOfficer || isLecturer
  const canEditEntry = (e: TimetableEntry) => isAdminOfficer || (isLecturer && e.lecturer === user?.id)

  const onSave = async (values: any) => {
    if (editing && editing !== 'new') {
      await updateM.mutateAsync({ id: editing.id, payload: { ...values, lecturer: isAdminOfficer ? Number(values.lecturer) : user?.id } })
    } else {
      await createM.mutateAsync({ ...values, lecturer: isAdminOfficer ? Number(values.lecturer) : user?.id })
    }
    setEditing(null)
  }

  const selectedFresh = selected ? entries.find(e => e.id === selected.id) ?? selected : null

  return (
    <PageContainer title="Timetable" description="Role-aware timetable views backed by verified /api/v1/timetable endpoints. Students/CRs see backend-scoped schedules; lecturers/admins/officers manage only where backend permissions allow.">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {isStudent ? <Button size="sm" variant={mode==='my'?'primary':'secondary'} onClick={()=>setMode('my')}>My timetable</Button> : null}
            {isLecturer || isAdminOfficer ? <Button size="sm" variant={mode==='lecturer'?'primary':'secondary'} onClick={()=>setMode('lecturer')}>{isAdminOfficer ? 'Lecturer view' : 'My teaching timetable'}</Button> : null}
            {isCR ? <Button size="sm" variant={mode==='class'?'primary':'secondary'} onClick={()=>setMode('class')}>My class timetable</Button> : null}
            {isAdminOfficer ? <Button size="sm" variant={mode==='manage'?'primary':'secondary'} onClick={()=>setMode('manage')}>Manage all</Button> : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {(['week','day','list'] as const).map(v => <Button key={v} size="sm" variant={view===v?'primary':'ghost'} onClick={()=>setView(v)}>{v[0].toUpperCase()+v.slice(1)} view</Button>)}
            {canCreate ? <div className="ml-auto"><Button size="sm" onClick={()=>setEditing('new')}>New timetable entry</Button></div> : null}
          </div>
          <TimetableFilters value={filters} onChange={setFilters} showAdminFilters={mode==='manage' && isAdminOfficer} />
          {mode==='class' && !classId ? <p className="text-sm text-warning">No class group found on your student profile; class timetable cannot be loaded.</p> : null}
          {mode==='manage' ? <p className="text-xs text-ink-muted">Management uses real backend IDs (course/period/class group/lecturer). Backend conflict validation is authoritative.</p> : null}
        </Card>

        {mode==='manage' && isAdminOfficer ? <TimetableImportPanel /> : null}

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-ink">{mode==='my'?'My timetable':mode==='lecturer'?'Lecturer timetable':mode==='class'?'Class timetable':'Timetable management'}</h3>
              <p className="text-xs text-ink-muted">{entries.length} session(s) shown. {view==='day' ? `Day: ${dayName(day)}.` : ''}</p>
            </div>
          </div>
          {active.error ? <Err error={active.error} /> : active.isLoading ? <LoadingState label="Loading timetable..." /> : entries.length === 0 ? <EmptyState description="No timetable entries were returned for the selected view/filters." title="No timetable entries" /> : (
            view === 'week' ? <TimetableWeekView entries={entries} onSelect={setSelected} />
            : view === 'day' ? <TimetableDayView day={day} entries={entries} onDayChange={setDay} onSelect={setSelected} />
            : <TimetableList entries={entries} onSelect={setSelected} canManage={canManage} onEdit={(e)=> canEditEntry(e) && setEditing(e)} />
          )}
        </Card>
      </div>

      {selectedFresh ? <TimetableDetails entry={selectedFresh} onClose={()=>setSelected(null)} canManage={canEditEntry(selectedFresh)} busy={busy}
        onEdit={()=>{ setEditing(selectedFresh); setSelected(null) }}
        onPublish={()=>{ void pubM.mutateAsync({id:selectedFresh.id}).then((r)=>setSelected(r)) }}
        onUnpublish={()=>{ void unpubM.mutateAsync({id:selectedFresh.id}).then((r)=>setSelected(r)) }}
        onCancel={()=>{ if (confirm('Cancel this timetable session?')) void cancelM.mutateAsync({id:selectedFresh.id}).then((r)=>setSelected(r)) }}
        onDelete={()=>{ if (confirm('Delete this timetable entry? This cannot be undone.')) void delM.mutateAsync(selectedFresh.id).then(()=>setSelected(null)) }}
      /> : null}

      {editing ? (
        <Dialog open title={editing === 'new' ? 'Create timetable entry' : `Edit timetable #${editing.id}`} description="Backend validates conflicts (class group, lecturer, venue), academic period/class-group/course consistency, and permissions." onClose={()=>setEditing(null)}>
          <div className="space-y-3">
            {(createM.error || updateM.error) ? <Err error={createM.error || updateM.error} /> : null}
            <TimetableForm initial={editing === 'new' ? { lecturer: isLecturer && !isAdminOfficer ? (user?.id ?? undefined) : undefined, status: 'DRAFT', session_type: 'LECTURE', day_of_week: day } : editing} submitting={createM.isPending || updateM.isPending} onCancel={()=>setEditing(null)} canChooseLecturer={isAdminOfficer} onSubmit={(v)=>void onSave(v)} />
          </div>
        </Dialog>
      ) : null}

      {(delM.error || pubM.error || unpubM.error || cancelM.error) ? <Card><Err error={delM.error || pubM.error || unpubM.error || cancelM.error} /></Card> : null}
    </PageContainer>
  )
}
