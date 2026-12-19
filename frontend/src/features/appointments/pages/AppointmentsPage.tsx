import { useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { StatusPill } from '@/components/ui/StatusPill'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { useAppointments, useApptAction, useAvailability, useCreateAppointment, useCreateAvailability, useGenerateSlots, useMarkSlotUnavailable, useQueue, useQueueActions, useSlots } from '../hooks/useAppointments'
import { availabilitySchema, createAppointmentSchema } from '../schemas'
import type { AppointmentRecord, QueueEntry, StaffAvailability } from '../types'
import type { z } from 'zod'

function Err({ error }: { error: unknown }) { return error ? <p className="text-sm text-danger" role="alert">{toApiError(error).message}</p> : null }
const apptTone = (s: string) => s === 'CONFIRMED' || s === 'COMPLETED' ? 'success' : s === 'CANCELLED' || s === 'REJECTED' || s === 'NO_SHOW' ? 'danger' : s === 'REQUESTED' || s === 'CR_REVIEW' ? 'warning' : 'info'
const queueTone = (s: string) => s === 'COMPLETED' ? 'success' : s === 'CANCELLED' || s === 'NO_SHOW' ? 'danger' : s === 'WAITING' ? 'warning' : 'info'
type CreateApptForm = z.input<typeof createAppointmentSchema>
type AvailForm = z.input<typeof availabilitySchema>

export function AppointmentsPage() {
  const { hasRole, user } = useAuth()
  const isStudent = hasRole('STUDENT'); const isCR = hasRole('CR'); const isStaff = hasRole('LECTURER') || hasRole('OFFICER'); const isAdmin = hasRole('ADMIN')
  const [tab, setTab] = useState<'appointments' | 'availability' | 'queue'>('appointments')
  const [selected, setSelected] = useState<AppointmentRecord | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showAvail, setShowAvail] = useState(false)
  const [statusFilter, setStatusFilter] = useState('')
  const appts = useAppointments()
  const avail = useAvailability((isStaff || isAdmin) ? (isAdmin ? undefined : { staff: user?.id }) : undefined)
  const queue = useQueue()
  const rows = useMemo(() => (appts.data?.results ?? []).filter((a) => !statusFilter || a.status === statusFilter), [appts.data, statusFilter])

  return (
    <PageContainer title="Appointments & Queue" description="Appointment workflow is backend-driven and CR-mediated (student -> CR -> staff). Slot availability/booking and queue numbers are backend-validated/calculated. Office Hours booking is a separate module and not duplicated here.">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['appointments', 'availability', 'queue'] as const).map((t) => (t !== 'availability' || isStaff || isAdmin) ? <Button key={t} onClick={() => setTab(t)} size="sm" variant={tab === t ? 'primary' : 'secondary'}>{t[0].toUpperCase() + t.slice(1)}</Button> : null)}
          </div>
          {tab === 'appointments' ? (
            <div className="grid gap-4 md:grid-cols-3">
              <Select label="Status filter" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {['REQUESTED', 'CR_REVIEW', 'FORWARDED_TO_STAFF', 'APPROVED', 'ASSIGNED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'NO_SHOW'].map((s) => <option key={s} value={s}>{s.replaceAll('_', ' ')}</option>)}
              </Select>
              <div className="flex items-end text-xs text-ink-muted">{isStudent ? 'Submit a request (routed to your active CR). Select a slot only after staff approves in STUDENT_SELECT mode.' : isCR ? 'Review/forward requests routed to you for your class scope.' : isStaff ? 'Act on forwarded appointments: approve/assign/reschedule/complete/no-show/reject.' : 'Admin can view/manage by backend permissions.'}</div>
              <div className="flex items-end justify-end">{isStudent ? <Button onClick={() => setShowCreate(true)}>New appointment request</Button> : null}</div>
            </div>
          ) : null}
          {tab === 'availability' && (isStaff || isAdmin) ? <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-ink-muted">Manage your availability and generate bookable slots. Slot generation is idempotent per backend.</p><Button onClick={() => setShowAvail(true)}>Add availability</Button></div> : null}
        </Card>

        {tab === 'appointments' ? (
          <Card className="space-y-4">
            <h3 className="text-base font-semibold text-ink">Appointments</h3>
            {appts.error ? <Err error={appts.error} /> : appts.isLoading ? <LoadingState label="Loading appointments..." /> : rows.length === 0 ? <EmptyState description="No appointments found for current role scope." title="No appointments" /> : (
              <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">ID</th><th className="px-3 py-2">Student / Staff</th><th className="px-3 py-2">When</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Mode</th><th className="px-3 py-2">Action</th></tr></thead><tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line/70">
                    <td className="px-3 py-3 text-ink-muted">#{a.id}</td>
                    <td className="px-3 py-3"><div className="font-medium text-ink">{a.student_name} → {a.staff_name}</div><div className="max-w-[28rem] truncate text-xs text-ink-muted">{a.purpose}</div></td>
                    <td className="px-3 py-3 text-ink-muted">{a.appointment_date ? `${a.appointment_date} ${a.start_time?.slice(0, 5) ?? ''}-${a.end_time?.slice(0, 5) ?? ''}` : 'Not scheduled'}</td>
                    <td className="px-3 py-3"><StatusPill tone={apptTone(a.status) as any}>{a.status.replaceAll('_', ' ')}</StatusPill></td>
                    <td className="px-3 py-3 text-ink-muted">{a.booking_mode.replaceAll('_', ' ')}</td>
                    <td className="px-3 py-3"><Button size="sm" variant="secondary" onClick={() => setSelected(a)}>Open</Button></td>
                  </tr>
                ))}
              </tbody></table></div>
            )}
          </Card>
        ) : null}

        {tab === 'availability' && (isStaff || isAdmin) ? <AvailabilityPanel rows={avail.data?.results ?? []} loading={avail.isLoading} error={avail.error} isAdmin={isAdmin} /> : null}
        {tab === 'queue' ? <QueuePanel rows={queue.data?.results ?? []} loading={queue.isLoading} error={queue.error} isStaff={isStaff || isAdmin} currentUserId={user?.id} /> : null}
      </div>

      {showCreate ? <CreateAppointmentDialog onClose={() => setShowCreate(false)} /> : null}
      {showAvail ? <CreateAvailabilityDialog onClose={() => setShowAvail(false)} staffId={user?.id} isAdmin={isAdmin} /> : null}
      {selected ? <AppointmentDetailDialog appt={selected} onClose={() => setSelected(null)} /> : null}
    </PageContainer>
  )
}

function AvailabilityPanel({ rows, loading, error, isAdmin }: { rows: StaffAvailability[]; loading: boolean; error: unknown; isAdmin: boolean }) {
  const [date, setDate] = useState('')
  const [genId, setGenId] = useState<number | null>(null)
  const [rangeStart, setRangeStart] = useState('')
  const [rangeEnd, setRangeEnd] = useState('')
  const gen = useGenerateSlots()
  const slots = useSlots(genId ? { staff: rows.find(r=>r.id===genId)?.staff, date: date || undefined } : undefined, !!genId)
  const markUnavailable = useMarkSlotUnavailable()
  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <h3 className="text-base font-semibold text-ink">Availability</h3>
        {error ? <Err error={error} /> : loading ? <LoadingState label="Loading availability..." /> : rows.length === 0 ? <EmptyState description="No availability records found." title="No availability" /> : (
          <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">Staff</th><th className="px-3 py-2">Date/Day</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Slot/Cap</th><th className="px-3 py-2">Location</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>
            {rows.map((a) => (
              <tr key={a.id} className="border-b border-line/70">
                <td className="px-3 py-3">{a.staff_name ?? `#${a.staff}`}{isAdmin ? <span className="text-xs text-ink-muted"> (id {a.staff})</span> : null}</td>
                <td className="px-3 py-3 text-ink-muted">{a.date ?? (a.day_of_week !== null ? ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][a.day_of_week] : '-')}</td>
                <td className="px-3 py-3 text-ink-muted">{a.start_time.slice(0,5)}-{a.end_time.slice(0,5)}</td>
                <td className="px-3 py-3 text-ink-muted">{a.slot_duration_minutes}m / {a.max_appointments_per_slot}</td>
                <td className="px-3 py-3 text-ink-muted">{a.location || a.meeting_method || '-'}</td>
                <td className="px-3 py-3"><Button size="sm" variant="secondary" onClick={() => { setGenId(a.id); setDate(a.date ?? '') }}>Generate / View slots</Button></td>
              </tr>
            ))}
          </tbody></table></div>
        )}
      </Card>

      {genId ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-3"><h3 className="text-base font-semibold text-ink">Slots for availability #{genId}</h3><Button size="sm" variant="ghost" onClick={()=>setGenId(null)}>Close</Button></div>
          <div className="grid gap-3 md:grid-cols-4">
            <Input label="Range start" type="date" value={rangeStart} onChange={(e)=>setRangeStart(e.target.value)} />
            <Input label="Range end" type="date" value={rangeEnd} onChange={(e)=>setRangeEnd(e.target.value)} />
            <div className="flex items-end"><Button disabled={gen.isPending || !rangeStart || !rangeEnd} onClick={()=>gen.mutate({id:genId,start_date:rangeStart,end_date:rangeEnd})}>{gen.isPending?'Generating...':'Generate slots'}</Button></div>
            <Input label="Filter date" type="date" value={date} onChange={(e)=>setDate(e.target.value)} />
          </div>
          <p className="text-xs text-ink-muted">Backend generates idempotent slots for the selected range (max 60 days). Use date filter to inspect slots.</p>
          {gen.error ? <Err error={gen.error} /> : null}
          {gen.data ? <p className="text-sm text-success">Created {gen.data.created} slot(s).</p> : null}
          {slots.error ? <Err error={slots.error} /> : slots.isLoading ? <LoadingState label="Loading slots..." /> : !slots.data ? <p className="text-sm text-ink-muted">Choose a date filter to load slots.</p> : slots.data.results.length === 0 ? <EmptyState description="No slots found for this filter." title="No slots" /> : (
            <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">Date</th><th className="px-3 py-2">Time</th><th className="px-3 py-2">Capacity</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Action</th></tr></thead><tbody>
              {slots.data.results.map((s)=>(
                <tr key={s.id} className="border-b border-line/70"><td className="px-3 py-2">{s.date}</td><td className="px-3 py-2">{s.start_time.slice(0,5)}-{s.end_time.slice(0,5)}</td><td className="px-3 py-2">{s.booked_count}/{s.capacity}</td><td className="px-3 py-2"><StatusPill tone={s.status==='AVAILABLE'?'success':s.status==='BOOKED'?'warning':'danger'}>{s.status}</StatusPill></td><td className="px-3 py-2">{s.status==='AVAILABLE' && s.booked_count===0 ? <Button size="sm" variant="ghost" disabled={markUnavailable.isPending} onClick={()=>markUnavailable.mutate(s.id)}>Mark unavailable</Button> : <span className="text-xs text-ink-muted">—</span>}</td></tr>
              ))}
            </tbody></table></div>
          )}
          {markUnavailable.error ? <Err error={markUnavailable.error} /> : null}
        </Card>
      ) : null}
    </div>
  )
}

function QueuePanel({ rows, loading, error, isStaff, currentUserId }: { rows: QueueEntry[]; loading: boolean; error: unknown; isStaff: boolean; currentUserId?: number }) {
  const q = useQueueActions()
  const [apptId, setApptId] = useState('')
  const [staffId, setStaffId] = useState(currentUserId ? String(currentUserId) : '')
  const [serviceDate, setServiceDate] = useState('')
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">Queue</h3>
          <p className="text-xs text-ink-muted">Queue numbers and status are backend-calculated. Check-in is allowed only for confirmed/assigned appointments (backend enforced).</p>
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Input label="Appointment ID (check-in)" value={apptId} onChange={(e)=>setApptId(e.target.value)} placeholder="e.g. 12" />
        <div className="flex items-end"><Button disabled={q.checkIn.isPending || !apptId} onClick={()=>q.checkIn.mutate(Number(apptId))}>{q.checkIn.isPending?'Checking in...':'Check in'}</Button></div>
        {isStaff ? <Input label="Staff ID (admin call-next)" value={staffId} onChange={(e)=>setStaffId(e.target.value)} placeholder="staff id" /> : <div />}
        {isStaff ? <Input label="Service date (optional)" type="date" value={serviceDate} onChange={(e)=>setServiceDate(e.target.value)} /> : <div />}
      </div>
      {isStaff ? <div className="flex flex-wrap gap-2"><Button size="sm" variant="secondary" disabled={q.callNext.isPending} onClick={()=>q.callNext.mutate({ staff_id: staffId?Number(staffId):undefined, service_date: serviceDate||undefined })}>{q.callNext.isPending?'Calling...':'Call next'}</Button></div> : null}
      {q.checkIn.error ? <Err error={q.checkIn.error} /> : null}
      {q.callNext.error ? <Err error={q.callNext.error} /> : null}
      {error ? <Err error={error} /> : loading ? <LoadingState label="Loading queue..." /> : rows.length === 0 ? <EmptyState description="No queue entries visible." title="No queue entries" /> : (
        <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">Queue #</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Student/Staff</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Checked in</th>{isStaff ? <th className="px-3 py-2">Actions</th> : null}</tr></thead><tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/70">
              <td className="px-3 py-3 font-medium text-ink">#{r.queue_number}</td>
              <td className="px-3 py-3 text-ink-muted">{r.service_date}</td>
              <td className="px-3 py-3 text-ink-muted">{r.student_name ?? `appt ${r.appointment}`} → {r.staff_name ?? `staff ${r.staff}`}</td>
              <td className="px-3 py-3"><StatusPill tone={queueTone(r.status) as any}>{r.status}</StatusPill></td>
              <td className="px-3 py-3 text-ink-muted">{new Date(r.checked_in_at).toLocaleString()}</td>
              {isStaff ? <td className="px-3 py-3"><div className="flex flex-wrap gap-1">
                <Button size="sm" variant="ghost" disabled={q.startServing.isPending} onClick={()=>q.startServing.mutate(r.id)}>Start</Button>
                <Button size="sm" variant="ghost" disabled={q.complete.isPending} onClick={()=>q.complete.mutate(r.id)}>Complete</Button>
                <Button size="sm" variant="ghost" disabled={q.skip.isPending} onClick={()=>q.skip.mutate(r.id)}>Skip</Button>
                <Button size="sm" variant="ghost" disabled={q.noShow.isPending} onClick={()=>q.noShow.mutate(r.id)}>No-show</Button>
                <Button size="sm" variant="ghost" disabled={q.cancel.isPending} onClick={()=>q.cancel.mutate(r.id)}>Cancel</Button>
              </div></td> : null}
            </tr>
          ))}
        </tbody></table></div>
      )}
      {(q.startServing.error || q.complete.error || q.skip.error || q.noShow.error || q.cancel.error) ? <Err error={q.startServing.error || q.complete.error || q.skip.error || q.noShow.error || q.cancel.error} /> : null}
    </Card>
  )
}

function CreateAppointmentDialog({ onClose }: { onClose: () => void }) {
  const m = useCreateAppointment()
  const form = useForm<CreateApptForm>({ resolver: zodResolver(createAppointmentSchema), defaultValues: { booking_mode: 'STUDENT_SELECT', purpose: '', staff: undefined as unknown as number } })
  const onSubmit = form.handleSubmit(async (values) => {
    await m.mutateAsync({
      staff: Number(values.staff),
      booking_mode: values.booking_mode,
      purpose: values.purpose,
      class_group: values.class_group ? Number(values.class_group) : undefined,
      academic_period: values.academic_period ? Number(values.academic_period) : undefined,
    })
    onClose()
  })
  return (
    <Dialog open title="New appointment request" description="Request is submitted to backend and routed to your active CR (CR-mediated). No direct student-to-lecturer booking bypass." onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button form="create-appt" type="submit" disabled={m.isPending}>{m.isPending ? 'Submitting...' : 'Submit request'}</Button></>}>
      <form id="create-appt" className="space-y-4" onSubmit={(e)=>void onSubmit(e)}>
        <Input label="Staff user ID (lecturer/officer)" type="number" {...form.register('staff')} error={form.formState.errors.staff?.message} helperText="No verified staff directory endpoint for student selection; use known staff user ID." />
        <Select label="Booking mode" {...form.register('booking_mode')} error={form.formState.errors.booking_mode?.message}>
          <option value="STUDENT_SELECT">STUDENT_SELECT (you pick slot after approval)</option>
          <option value="STAFF_ASSIGN">STAFF_ASSIGN (staff assigns slot)</option>
        </Select>
        <Textarea label="Purpose" rows={4} {...form.register('purpose')} error={form.formState.errors.purpose?.message} />
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="Class group ID (optional)" type="number" {...form.register('class_group')} />
          <Input label="Academic period ID (optional)" type="number" {...form.register('academic_period')} />
        </div>
        {m.error ? <Err error={m.error} /> : null}
      </form>
    </Dialog>
  )
}

function CreateAvailabilityDialog({ onClose, staffId, isAdmin }: { onClose: () => void; staffId?: number; isAdmin: boolean }) {
  const m = useCreateAvailability()
  const form = useForm<AvailForm>({ resolver: zodResolver(availabilitySchema), defaultValues: { staff: staffId, slot_duration_minutes: 30, max_appointments_per_slot: 1, is_active: true, location: '', meeting_method: '' } })
  const onSubmit = form.handleSubmit(async (values) => {
    await m.mutateAsync({
      ...values,
      staff: isAdmin && values.staff ? Number(values.staff) : staffId,
      date: values.date || null,
      day_of_week: values.date ? null : (values.day_of_week === undefined || values.day_of_week === null || (values.day_of_week as unknown) === '' ? null : Number(values.day_of_week)),
      slot_duration_minutes: Number(values.slot_duration_minutes),
      max_appointments_per_slot: Number(values.max_appointments_per_slot),
    })
    onClose()
  })
  return (
    <Dialog open title="Add availability" description="Creates a real StaffAvailability record. Provide either a specific date or day_of_week (backend validates)." onClose={onClose} actions={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button form="create-avail" type="submit" disabled={m.isPending}>{m.isPending ? 'Saving...' : 'Save availability'}</Button></>}>
      <form id="create-avail" className="space-y-4" onSubmit={(e)=>void onSubmit(e)}>
        {isAdmin ? <Input label="Staff ID" type="number" {...form.register('staff')} /> : <p className="text-xs text-ink-muted">Staff: your account (#{staffId}).</p>}
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="Date (specific)" type="date" {...form.register('date')} />
          <Select label="Day of week (recurring)" {...form.register('day_of_week')}><option value="">(none)</option><option value="0">Monday</option><option value="1">Tuesday</option><option value="2">Wednesday</option><option value="3">Thursday</option><option value="4">Friday</option><option value="5">Saturday</option><option value="6">Sunday</option></Select>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="Start time" type="time" {...form.register('start_time')} error={form.formState.errors.start_time?.message} />
          <Input label="End time" type="time" {...form.register('end_time')} error={form.formState.errors.end_time?.message} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="Slot duration (minutes)" type="number" {...form.register('slot_duration_minutes')} />
          <Input label="Max appointments per slot" type="number" {...form.register('max_appointments_per_slot')} />
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <Input label="Location" {...form.register('location')} />
          <Input label="Meeting method" {...form.register('meeting_method')} placeholder="In-person / Online / Phone" />
        </div>
        {m.error ? <Err error={m.error} /> : null}
      </form>
    </Dialog>
  )
}

function AppointmentDetailDialog({ appt, onClose }: { appt: AppointmentRecord; onClose: () => void }) {
  const { hasRole, user } = useAuth()
  const isCR = hasRole('CR'); const isStaff = hasRole('LECTURER') || hasRole('OFFICER'); const isAdmin = hasRole('ADMIN'); const isStudent = hasRole('STUDENT')
  const canCR = isAdmin || (isCR && appt.routed_through_cr === user?.id)
  const canStaff = isAdmin || (isStaff && appt.staff === user?.id)
  const canStudent = isAdmin || (isStudent && appt.student === user?.id)
  const actions = useApptAction()
  const [note, setNote] = useState('')
  const [slotId, setSlotId] = useState('')
  const [slotDate, setSlotDate] = useState(appt.appointment_date ?? '')
  const slots = useSlots({ staff: appt.staff, available_only: true, date: slotDate || undefined, status: 'AVAILABLE' }, (canStaff || (canStudent && appt.booking_mode === 'STUDENT_SELECT' && appt.status === 'APPROVED')))
  const busy = Object.values(actions).some((m: any) => m.isPending)
  const err = (Object.values(actions).find((m: any) => m.error) as any)?.error

  const run = async (fn: () => Promise<unknown>) => { await fn(); onClose() }
  return (
    <Dialog open title={`Appointment #${appt.id}`} description={`${appt.student_name} → ${appt.staff_name} • ${appt.status.replaceAll('_',' ')}`} onClose={onClose} actions={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2 text-sm">
          <div><p className="text-xs text-ink-muted">Purpose</p><p className="text-ink whitespace-pre-wrap">{appt.purpose}</p></div>
          <div className="space-y-1 text-ink-muted">
            <p><span className="text-ink">Status:</span> {appt.status}</p>
            <p><span className="text-ink">Booking mode:</span> {appt.booking_mode}</p>
            <p><span className="text-ink">Slot:</span> {appt.appointment_date ? `${appt.appointment_date} ${appt.start_time?.slice(0,5)}-${appt.end_time?.slice(0,5)}` : 'Not scheduled'}</p>
            <p><span className="text-ink">Location/Method:</span> {appt.location || '-'} / {appt.meeting_method || '-'}</p>
            <p><span className="text-ink">CR routed through:</span> {appt.routed_through_cr ?? '-'}</p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-sm font-medium text-ink">Action note (optional)</label>
          <Textarea value={note} onChange={(e)=>setNote(e.target.value)} rows={2} placeholder="Note for history/transition" />
        </div>

        <div className="flex flex-wrap gap-2">
          {canCR && (appt.status === 'REQUESTED' || appt.status === 'CR_REVIEW') ? <Button size="sm" variant="secondary" disabled={busy} onClick={()=>void run(()=>actions.crReview.mutateAsync({id:appt.id,note}))}>CR review</Button> : null}
          {canCR && (appt.status === 'REQUESTED' || appt.status === 'CR_REVIEW') ? <Button size="sm" disabled={busy} onClick={()=>void run(()=>actions.forward.mutateAsync({id:appt.id,note}))}>Forward to staff</Button> : null}
          {canStaff && appt.status === 'FORWARDED_TO_STAFF' ? <Button size="sm" disabled={busy} onClick={()=>void run(()=>actions.approve.mutateAsync({id:appt.id,note,booking_mode:appt.booking_mode}))}>Approve</Button> : null}
          {canStaff && ['APPROVED','ASSIGNED','CONFIRMED','FORWARDED_TO_STAFF'].includes(appt.status) ? <Button size="sm" variant="secondary" disabled={busy} onClick={()=>void run(()=>actions.reject.mutateAsync({id:appt.id,note}))}>Reject</Button> : null}
          {canStaff && ['CONFIRMED','ASSIGNED'].includes(appt.status) ? <Button size="sm" disabled={busy} onClick={()=>void run(()=>actions.complete.mutateAsync({id:appt.id,note}))}>Complete</Button> : null}
          {canStaff && ['CONFIRMED','ASSIGNED'].includes(appt.status) ? <Button size="sm" variant="secondary" disabled={busy} onClick={()=>void run(()=>actions.noShow.mutateAsync({id:appt.id,note}))}>No show</Button> : null}
          {(canStaff || canStudent) && !['COMPLETED','CANCELLED','REJECTED','NO_SHOW'].includes(appt.status) ? <Button size="sm" variant="danger" disabled={busy} onClick={()=>void run(()=>actions.cancel.mutateAsync({id:appt.id,note}))}>Cancel</Button> : null}
        </div>

        {(canStaff && ['APPROVED','ASSIGNED','CONFIRMED','FORWARDED_TO_STAFF'].includes(appt.status)) || (canStudent && appt.booking_mode === 'STUDENT_SELECT' && appt.status === 'APPROVED') ? (
          <Card className="space-y-3 bg-surface-muted/40">
            <h4 className="text-sm font-semibold text-ink">Slot selection / assignment (backend-validated)</h4>
            <div className="grid gap-3 md:grid-cols-3">
              <Input label="Filter available slots by date" type="date" value={slotDate} onChange={(e)=>setSlotDate(e.target.value)} />
              <Select label="Available slot" value={slotId} onChange={(e)=>setSlotId(e.target.value)}>
                <option value="">Select slot</option>
                {(slots.data?.results ?? []).map((s) => <option key={s.id} value={s.id}>{s.date} {s.start_time.slice(0,5)}-{s.end_time.slice(0,5)} ({s.booked_count}/{s.capacity})</option>)}
              </Select>
              <div className="flex items-end gap-2">
                {canStudent && appt.booking_mode === 'STUDENT_SELECT' && appt.status === 'APPROVED' ? <Button disabled={!slotId || busy} onClick={()=>void run(()=>actions.selectSlot.mutateAsync({id:appt.id,slot_id:Number(slotId),note}))}>Select slot</Button> : null}
                {canStaff && ['APPROVED','FORWARDED_TO_STAFF','ASSIGNED','CONFIRMED'].includes(appt.status) ? <Button disabled={!slotId || busy} onClick={()=>void run(()=>actions.assignSlot.mutateAsync({id:appt.id,slot_id:Number(slotId),note}))}>Assign slot</Button> : null}
                {canStaff && ['APPROVED','ASSIGNED','CONFIRMED'].includes(appt.status) ? <Button variant="secondary" disabled={!slotId || busy} onClick={()=>void run(()=>actions.reschedule.mutateAsync({id:appt.id,slot_id:Number(slotId),note}))}>Reschedule</Button> : null}
              </div>
            </div>
            {slots.error ? <Err error={slots.error} /> : slots.isLoading ? <p className="text-xs text-ink-muted">Loading slots...</p> : <p className="text-xs text-ink-muted">Showing {slots.data?.results.length ?? 0} available slot(s) for staff #{appt.staff}{slotDate ? ` on ${slotDate}` : ''}.</p>}
          </Card>
        ) : null}

        {err ? <Err error={err} /> : null}

        <div className="space-y-2">
          <h4 className="text-sm font-semibold text-ink">History</h4>
          {appt.history?.length ? <div className="space-y-2">{appt.history.map((h) => <div key={h.id} className="rounded-md border border-line bg-surface-muted/40 p-3 text-xs"><div className="flex justify-between gap-2"><span className="font-medium text-ink">{h.action} ({h.previous_status || '—'} → {h.new_status})</span><span className="text-ink-muted">{new Date(h.created_at).toLocaleString()}</span></div><p className="text-ink-muted">By {h.actor_name} (#{h.actor})</p>{h.note ? <p className="mt-1 text-ink whitespace-pre-wrap">{h.note}</p> : null}</div>)}</div> : <p className="text-sm text-ink-muted">No history returned.</p>}
        </div>
      </div>
    </Dialog>
  )
}
