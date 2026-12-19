import { useState } from 'react'
import { PageHeader } from '@/components/ui/PageHeader'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { DashboardErrorState } from '@/features/dashboards/shared/components'
import { Dialog } from '@/components/ui/Dialog'
import { useAuth } from '@/features/auth/useAuth'
import { useClassGroups, useCourses, useAcademicPeriods } from '@/features/academics/hooks/useAcademics'
import { AttendanceStatusBadge } from '../components/AttendanceStatusBadge'
import { fmtDate, fmtDateTime, fmtTime, RECORD_STATUSES, SESSION_STATUSES, SESSION_TYPES } from '../utils'
import type { EligibleStudent } from '../types'
import { useAttendanceReport, useCancelSession, useCheckIn, useClassrooms, useCloseSession, useCompleteSession, useCreateClassroom, useCreateSession, useEligibleStudents, useLockSession, useMarkAttendance, useMyActiveSessions, useMyAttendance, useMyAttendanceSummary, useOpenSession, useSessionAttempts, useSessionProgress, useSessions, useSessionDetail, useUpdateClassroom } from '../hooks/useAttendance'

function errMsg(e: unknown) { const anyE = e as any; return anyE?.response?.data?.detail || anyE?.response?.data?.code || anyE?.response?.data?.non_field_errors?.[0] || anyE?.message || 'Request failed.' }

export function AttendancePage() {
  const { hasRole, user } = useAuth()
  const isStudent = hasRole('STUDENT')
  const isAdmin = hasRole('ADMIN')
  const isOfficer = hasRole('OFFICER')
  const isLecturer = hasRole('LECTURER')
  const isCR = hasRole('CR')
  const canManage = isAdmin || isOfficer || isLecturer
  const canManageClassrooms = isAdmin || isOfficer

  const [filters, setFilters] = useState<Record<string, string>>({})
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [showClassroom, setShowClassroom] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelId, setCancelId] = useState<number | null>(null)
  const [markRows, setMarkRows] = useState<Record<number, { status: string; remarks: string }>>({})
  const [correctionReason, setCorrectionReason] = useState('')
  const [reportType, setReportType] = useState<'course' | 'class-group' | 'student'>('course')
  const [reportParams, setReportParams] = useState<Record<string, string>>({})
  const [runReport, setRunReport] = useState(false)
  const [locState, setLocState] = useState<{ status: 'idle' | 'loading' | 'ready' | 'error'; lat?: number; lon?: number; accuracy?: number; message?: string }>({ status: 'idle' })
  const [checkInSessionId, setCheckInSessionId] = useState<number | null>(null)

  const coursesQ = useCourses()
  const periodsQ = useAcademicPeriods()
  const classGroupsQ = useClassGroups()
  const classroomsQ = useClassrooms()
  const sessionsQ = useSessions(filters, canManage || isCR)
  const detailQ = useSessionDetail(selectedId)
  const eligibleQ = useEligibleStudents(selectedId, (canManage || isCR) && !!selectedId)
  const progressQ = useSessionProgress(selectedId, (canManage || isCR) && !!selectedId)
  const attemptsQ = useSessionAttempts(selectedId, canManage && !!selectedId)
  const myQ = useMyAttendance(filters, isStudent)
  const activeSessionsQ = useMyActiveSessions(isStudent)
  const [summaryCourse, setSummaryCourse] = useState('')
  const [summaryPeriod, setSummaryPeriod] = useState('')
  const summaryQ = useMyAttendanceSummary(summaryCourse ? { course: summaryCourse, ...(summaryPeriod ? { academic_period: summaryPeriod } : {}) } : undefined, isStudent)

  const createM = useCreateSession(); const openM = useOpenSession(); const closeM = useCloseSession(); const completeM = useCompleteSession(); const lockM = useLockSession(); const cancelM = useCancelSession(); const markM = useMarkAttendance(); const checkInM = useCheckIn()
  const createClassroomM = useCreateClassroom(); const updateClassroomM = useUpdateClassroom()
  const reportQ = useAttendanceReport(runReport ? { type: reportType, ...reportParams } : undefined, runReport && (canManage || isCR))

  const [form, setForm] = useState({ course: '', academic_period: '', class_group: '', timetable_entry: '', classroom: '', session_date: '', start_time: '', end_time: '', check_in_opens_at: '', check_in_closes_at: '', geofence_required: false, session_type: 'LECTURE', topic_or_description: '', notes: '' })
  const setF = (k: string, v: string | boolean) => setForm((p) => ({ ...p, [k]: v }))
  const [classroomForm, setClassroomForm] = useState({ id: '', name: '', code: '', latitude: '', longitude: '', geofence_width_m: '50', geofence_length_m: '50', max_gps_accuracy_m: '50', geofence_enabled: true, is_active: true, notes: '' })
  const setCF = (k: string, v: string | boolean) => setClassroomForm((p) => ({ ...p, [k]: v }))

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    const payload: Record<string, unknown> = {
      course: Number(form.course), academic_period: Number(form.academic_period), class_group: Number(form.class_group),
      timetable_entry: form.timetable_entry ? Number(form.timetable_entry) : null,
      classroom: form.classroom ? Number(form.classroom) : null,
      session_date: form.session_date, start_time: form.start_time, end_time: form.end_time,
      check_in_opens_at: form.check_in_opens_at || null, check_in_closes_at: form.check_in_closes_at || null,
      geofence_required: form.geofence_required,
      session_type: form.session_type, topic_or_description: form.topic_or_description, notes: form.notes,
    }
    await createM.mutateAsync(payload); setShowCreate(false)
    setForm({ course: '', academic_period: '', class_group: '', timetable_entry: '', classroom: '', session_date: '', start_time: '', end_time: '', check_in_opens_at: '', check_in_closes_at: '', geofence_required: false, session_type: 'LECTURE', topic_or_description: '', notes: '' })
  }

  async function onSaveClassroom(e: React.FormEvent) {
    e.preventDefault()
    const payload: Record<string, unknown> = {
      name: classroomForm.name, code: classroomForm.code,
      latitude: classroomForm.latitude === '' ? null : classroomForm.latitude,
      longitude: classroomForm.longitude === '' ? null : classroomForm.longitude,
      geofence_width_m: Number(classroomForm.geofence_width_m), geofence_length_m: Number(classroomForm.geofence_length_m),
      max_gps_accuracy_m: Number(classroomForm.max_gps_accuracy_m),
      geofence_enabled: classroomForm.geofence_enabled, is_active: classroomForm.is_active, notes: classroomForm.notes,
    }
    if (classroomForm.id) await updateClassroomM.mutateAsync({ id: Number(classroomForm.id), payload })
    else await createClassroomM.mutateAsync(payload)
    setClassroomForm({ id: '', name: '', code: '', latitude: '', longitude: '', geofence_width_m: '50', geofence_length_m: '50', max_gps_accuracy_m: '50', geofence_enabled: true, is_active: true, notes: '' })
  }

  const selected = detailQ.data
  const canManageSelected = !!selected && (isAdmin || isOfficer || (isLecturer && selected.lecturer === user?.id))
  function setRow(id: number, patch: Partial<{ status: string; remarks: string }>) { setMarkRows((p) => ({ ...p, [id]: { status: p[id]?.status ?? 'PRESENT', remarks: p[id]?.remarks ?? '', ...patch } })) }
  function loadRows(rows: EligibleStudent[]) { const next: Record<number, { status: string; remarks: string }> = {}; rows.forEach((r) => { next[r.student_id] = { status: r.attendance_status ?? 'PRESENT', remarks: r.remarks ?? '' } }); setMarkRows(next) }
  async function submitMark() {
    if (!selectedId || !eligibleQ.data) return
    const records = eligibleQ.data.map((s) => ({ student_id: s.student_id, status: markRows[s.student_id]?.status ?? s.attendance_status ?? 'PRESENT', remarks: markRows[s.student_id]?.remarks ?? '' }))
    await markM.mutateAsync({ id: selectedId, payload: { records, ...(correctionReason ? { correction_reason: correctionReason } : {}) } }); setCorrectionReason('')
  }

  function requestLocation() {
    if (!navigator.geolocation) { setLocState({ status: 'error', message: 'Geolocation is not supported by this browser/device.' }); return }
    setLocState({ status: 'loading', message: 'Requesting GPS location. Please allow location permission.' })
    navigator.geolocation.getCurrentPosition(
      (pos) => setLocState({ status: 'ready', lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: pos.coords.accuracy, message: 'Location captured. Review accuracy before submitting.' }),
      (err) => {
        const msg = err.code === err.PERMISSION_DENIED ? 'Location permission denied. Enable location access for this site and retry.'
          : err.code === err.POSITION_UNAVAILABLE ? 'Location unavailable. Move to an open area and retry.'
            : err.code === err.TIMEOUT ? 'Location request timed out. Retry.'
              : 'Unable to get location.'
        setLocState({ status: 'error', message: msg })
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    )
  }

  async function submitCheckIn() {
    if (!checkInSessionId || locState.lat == null || locState.lon == null || locState.accuracy == null) return
    await checkInM.mutateAsync({ id: checkInSessionId, payload: { latitude: locState.lat, longitude: locState.lon, accuracy_m: locState.accuracy, client_metadata: { captured_at: new Date().toISOString() } } })
  }

  const courseOptions = [{ value: '', label: 'All courses' }, ...(coursesQ.data?.results || []).map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }))]
  const periodOptions = [{ value: '', label: 'All periods' }, ...(periodsQ.data?.results || []).map((p) => ({ value: String(p.id), label: p.name }))]
  const classGroupOptions = [{ value: '', label: 'All class groups' }, ...(classGroupsQ.data?.results || []).map((g) => ({ value: String(g.id), label: `${g.group_code} (Y${g.year_of_study})` }))]
  const classroomOptions = [{ value: '', label: 'No classroom / geofence not required' }, ...(classroomsQ.data?.results || []).map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}${c.geofence_enabled ? '' : ' (geofence disabled)'}` }))]

  return (
    <div className="space-y-6">
      <PageHeader title="Attendance" description="GPS-geofenced attendance sessions and records. Backend verifies identity, enrollment, session window, and classroom geofence." actions={(canManage || canManageClassrooms) ? <div className="flex gap-2">{canManage && <Button onClick={() => setShowCreate((v) => !v)}>{showCreate ? 'Close' : 'New session'}</Button>}{canManageClassrooms && <Button variant="secondary" onClick={() => setShowClassroom((v) => !v)}>{showClassroom ? 'Close classrooms' : 'Manage classrooms'}</Button>}</div> : undefined} />

      {isStudent && (
        <>
          <Card title="Active attendance sessions (self check-in)" description="Only check in for yourself when physically present in the authorized classroom. The backend verifies GPS location, accuracy, enrollment, and session window.">
            {activeSessionsQ.isLoading ? <LoadingState /> : activeSessionsQ.error ? <DashboardErrorState error={activeSessionsQ.error} /> : !activeSessionsQ.data?.length ? <EmptyState title="No active sessions" description="No open attendance sessions are currently available for your enrolled classes." /> : (
              <div className="space-y-3">
                {activeSessionsQ.data.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-semibold text-slate-900">{s.course_code} - {s.course_name}</div>
                        <div className="text-sm text-slate-600">{fmtDate(s.session_date)} {fmtTime(s.start_time)}-{fmtTime(s.end_time)} · {s.class_group_code} · {s.classroom_name || s.classroom_code || 'No classroom set'}</div>
                        <div className="mt-1 text-xs text-slate-500">Lecturer: {s.lecturer_username || '-'} · Window: {fmtDateTime(s.check_in_opens_at || null)} to {fmtDateTime(s.check_in_closes_at || null)} · Geofence: {s.geofence_required ? 'Required' : 'Not required'}</div>
                      </div>
                      <div className="flex items-center gap-2"><AttendanceStatusBadge status={s.status} />{s.already_checked_in ? <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">Checked in</span> : null}</div>
                    </div>
                    {!s.already_checked_in && s.status === 'OPEN' && (
                      <div className="mt-3">
                        <Button variant="secondary" onClick={() => { setCheckInSessionId(s.id); setLocState({ status: 'idle' }); checkInM.reset() }}>Check in for this session</Button>
                      </div>
                    )}
                    {s.already_checked_in && <div className="mt-2 text-sm text-emerald-700">Checked in at {fmtDateTime(s.my_check_in_time || null)} ({s.my_record_status || 'PRESENT'}).</div>}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Dialog open={checkInSessionId !== null} title="GPS self check-in" description="Capture your current device location and submit it for backend verification. Do not submit check-in for another student." onClose={() => { setCheckInSessionId(null); setLocState({ status: 'idle' }); checkInM.reset() }}
            actions={<><Button variant="secondary" onClick={() => { setCheckInSessionId(null); setLocState({ status: 'idle' }); checkInM.reset() }}>Close</Button><Button onClick={() => void submitCheckIn()} disabled={checkInM.isPending || locState.status !== 'ready' || locState.lat == null}>{checkInM.isPending ? 'Submitting...' : 'Submit check-in'}</Button></>}>
            <div className="space-y-3 text-sm">
              <div className="rounded-xl bg-slate-50 p-3 text-slate-700">Your browser will ask for location permission. Location is used only for this check-in submission. Backend validation is authoritative.</div>
              <Button variant="secondary" onClick={requestLocation} disabled={locState.status === 'loading'}>{locState.status === 'loading' ? 'Getting location...' : 'Get current location'}</Button>
              {locState.message && <div className={`rounded-xl p-3 ${locState.status === 'error' ? 'bg-rose-50 text-rose-700' : 'bg-blue-50 text-blue-700'}`}>{locState.message}</div>}
              {locState.status === 'ready' && (
                <div className="rounded-xl border border-slate-200 p-3">
                  <div>Latitude: <span className="font-medium">{locState.lat?.toFixed(6)}</span></div>
                  <div>Longitude: <span className="font-medium">{locState.lon?.toFixed(6)}</span></div>
                  <div>Accuracy: <span className="font-medium">{locState.accuracy?.toFixed(1)} m</span></div>
                  {(locState.accuracy || 0) > 50 && <div className="mt-2 text-amber-700">Accuracy is low (&gt;50m). Backend may reject this check-in depending on classroom settings.</div>}
                </div>
              )}
              {checkInM.error && <div className="rounded-xl bg-rose-50 p-3 text-rose-700">{errMsg(checkInM.error)}</div>}
              {checkInM.data && <div className="rounded-xl bg-emerald-50 p-3 text-emerald-800">Attendance check-in accepted. Status: {checkInM.data.record.status}. Time: {fmtDateTime(checkInM.data.record.check_in_time)}.</div>}
            </div>
          </Dialog>

          <Card title="My attendance summary" description="Summary is calculated from finalized sessions only. Warning threshold is internal and not an official Mzumbe University policy.">
            <div className="grid gap-3 md:grid-cols-3">
              <Select label="Course" value={summaryCourse} onChange={(e) => setSummaryCourse(e.target.value)} options={[{ value: '', label: 'Select course' }, ...(coursesQ.data?.results || []).map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }))]} />
              <Select label="Academic period (optional)" value={summaryPeriod} onChange={(e) => setSummaryPeriod(e.target.value)} options={periodOptions} />
              <div className="flex items-end text-sm text-slate-500">Select a course to load summary.</div>
            </div>
            {summaryQ.isLoading && <div className="mt-4"><LoadingState label="Loading summary..." /></div>}
            {summaryQ.error && <div className="mt-4"><DashboardErrorState error={summaryQ.error} /></div>}
            {summaryQ.data && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
                {[['Present', summaryQ.data.present], ['Absent', summaryQ.data.absent], ['Late', summaryQ.data.late], ['Excused', summaryQ.data.excused], ['Eligible', summaryQ.data.total_eligible_sessions], ['Attendance %', `${summaryQ.data.attendance_percentage}%`]].map(([l, v]) => <div key={String(l)} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="text-xs text-slate-500">{l}</div><div className="mt-1 text-xl font-semibold text-slate-900">{v as any}</div></div>)}
                {summaryQ.data.warning && <div className="sm:col-span-2 lg:col-span-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Low attendance warning: below {summaryQ.data.warning_threshold_percent}%. This is an internal warning, not an official MU policy.</div>}
              </div>
            )}
          </Card>

          <Card title="My attendance records" description="Your own attendance records from finalized sessions.">
            <div className="mb-4 grid gap-3 md:grid-cols-4">
              <Select label="Course" value={filters.course || ''} onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value }))} options={courseOptions} />
              <Select label="Period" value={filters.academic_period || ''} onChange={(e) => setFilters((f) => ({ ...f, academic_period: e.target.value }))} options={periodOptions} />
              <Input label="From" type="date" value={filters.date_from || ''} onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))} />
              <Input label="To" type="date" value={filters.date_to || ''} onChange={(e) => setFilters((f) => ({ ...f, date_to: e.target.value }))} />
            </div>
            {myQ.isLoading ? <LoadingState /> : myQ.error ? <DashboardErrorState error={myQ.error} /> : !myQ.data?.length ? <EmptyState title="No attendance records" description="No finalized attendance records found for the selected filters." /> : (
              <div className="overflow-auto"><table className="min-w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Course</th><th className="py-2 pr-3">Session</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Source</th><th className="py-2 pr-3">Remarks</th></tr></thead><tbody>
                {myQ.data.map((r) => <tr key={r.id} className="border-b last:border-0"><td className="py-2 pr-3">{fmtDate((r as any).session_date || '')}</td><td className="py-2 pr-3">{(r as any).course_code || r.attendance_session}</td><td className="py-2 pr-3">#{r.attendance_session}</td><td className="py-2 pr-3"><AttendanceStatusBadge status={r.status} /></td><td className="py-2 pr-3">{r.source || '-'}</td><td className="py-2 pr-3">{r.remarks || '-'}</td></tr>)}
              </tbody></table></div>
            )}
          </Card>
        </>
      )}

      {canManageClassrooms && showClassroom && (
        <Card title="Classroom geofence configuration" description="Admin/Officer only. Coordinates must be captured at the actual classroom location. Default is 50m x 50m rectangular geofence (not radius).">
          <form onSubmit={onSaveClassroom} className="grid gap-3 md:grid-cols-3">
            <Input label="Classroom ID (for update)" value={classroomForm.id} onChange={(e) => setCF('id', e.target.value)} placeholder="Leave empty to create" />
            <Input label="Name" value={classroomForm.name} onChange={(e) => setCF('name', e.target.value)} />
            <Input label="Code" value={classroomForm.code} onChange={(e) => setCF('code', e.target.value)} />
            <Input label="Latitude" value={classroomForm.latitude} onChange={(e) => setCF('latitude', e.target.value)} placeholder="-6.800000" />
            <Input label="Longitude" value={classroomForm.longitude} onChange={(e) => setCF('longitude', e.target.value)} placeholder="39.283300" />
            <Input label="Max GPS accuracy (m)" value={classroomForm.max_gps_accuracy_m} onChange={(e) => setCF('max_gps_accuracy_m', e.target.value)} />
            <Input label="Geofence width meters (E-W)" value={classroomForm.geofence_width_m} onChange={(e) => setCF('geofence_width_m', e.target.value)} />
            <Input label="Geofence length meters (N-S)" value={classroomForm.geofence_length_m} onChange={(e) => setCF('geofence_length_m', e.target.value)} />
            <Select label="Geofence enabled" value={String(classroomForm.geofence_enabled)} onChange={(e) => setCF('geofence_enabled', e.target.value === 'true')} options={[{ value: 'true', label: 'Enabled' }, { value: 'false', label: 'Disabled' }]} />
            <Select label="Active" value={String(classroomForm.is_active)} onChange={(e) => setCF('is_active', e.target.value === 'true')} options={[{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }]} />
            <div className="md:col-span-3"><Textarea label="Notes" value={classroomForm.notes} onChange={(e) => setCF('notes', e.target.value)} /></div>
            {(createClassroomM.error || updateClassroomM.error) && <div className="md:col-span-3 text-sm text-rose-600">{errMsg(createClassroomM.error || updateClassroomM.error)}</div>}
            <div className="md:col-span-3"><Button type="submit" disabled={createClassroomM.isPending || updateClassroomM.isPending}>{(createClassroomM.isPending || updateClassroomM.isPending) ? 'Saving...' : (classroomForm.id ? 'Update classroom' : 'Create classroom')}</Button></div>
          </form>
          <div className="mt-4 overflow-auto">
            <table className="min-w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2 pr-3">ID</th><th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Lat/Lon</th><th className="py-2 pr-3">Size</th><th className="py-2 pr-3">Accuracy</th><th className="py-2 pr-3">Flags</th><th className="py-2 pr-3">Action</th></tr></thead>
              <tbody>{(classroomsQ.data?.results || []).map((c) => <tr key={c.id} className="border-b last:border-0"><td className="py-2 pr-3">{c.id}</td><td className="py-2 pr-3">{c.code}</td><td className="py-2 pr-3">{c.name}</td><td className="py-2 pr-3">{c.latitude ?? '-'}, {c.longitude ?? '-'}</td><td className="py-2 pr-3">{c.geofence_width_m}m x {c.geofence_length_m}m</td><td className="py-2 pr-3">{c.max_gps_accuracy_m}m</td><td className="py-2 pr-3">{c.geofence_enabled ? 'Geofence on' : 'Geofence off'} / {c.is_active ? 'Active' : 'Inactive'}</td><td className="py-2 pr-3"><Button variant="secondary" onClick={() => setClassroomForm({ id: String(c.id), name: c.name, code: c.code, latitude: c.latitude ?? '', longitude: c.longitude ?? '', geofence_width_m: String(c.geofence_width_m), geofence_length_m: String(c.geofence_length_m), max_gps_accuracy_m: String(c.max_gps_accuracy_m), geofence_enabled: c.geofence_enabled, is_active: c.is_active, notes: c.notes || '' })}>Edit</Button></td></tr>)}</tbody></table>
          </div>
        </Card>
      )}

      {canManage && (
        <>
          {showCreate && (
            <Card title="Create attendance session" description="Lecturers create sessions for themselves; admins/officers may select a lecturer via backend rules. For GPS self-check-in, select a classroom with coordinates and enable geofence requirement.">
              <form onSubmit={onCreate} className="grid gap-3 md:grid-cols-2">
                <Select label="Course" value={form.course} onChange={(e) => setF('course', e.target.value)} options={[{ value: '', label: 'Select course' }, ...(coursesQ.data?.results || []).map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }))]} />
                <Select label="Academic period" value={form.academic_period} onChange={(e) => setF('academic_period', e.target.value)} options={[{ value: '', label: 'Select period' }, ...(periodsQ.data?.results || []).map((p) => ({ value: String(p.id), label: p.name }))]} />
                <Select label="Class group" value={form.class_group} onChange={(e) => setF('class_group', e.target.value)} options={[{ value: '', label: 'Select class group' }, ...(classGroupsQ.data?.results || []).map((g) => ({ value: String(g.id), label: `${g.group_code} (Y${g.year_of_study})` }))]} />
                <Select label="Classroom (geofence)" value={form.classroom} onChange={(e) => setF('classroom', e.target.value)} options={classroomOptions} />
                <Input label="Timetable entry ID (optional)" value={form.timetable_entry} onChange={(e) => setF('timetable_entry', e.target.value)} />
                <Select label="Session type" value={form.session_type} onChange={(e) => setF('session_type', e.target.value)} options={SESSION_TYPES.map((s) => ({ value: s, label: s }))} />
                <Input label="Session date" type="date" value={form.session_date} onChange={(e) => setF('session_date', e.target.value)} />
                <Select label="Geofence required" value={String(form.geofence_required)} onChange={(e) => setF('geofence_required', e.target.value === 'true')} options={[{ value: 'false', label: 'No (manual/legacy mode)' }, { value: 'true', label: 'Yes (GPS self-check-in required)' }]} />
                <Input label="Start time" type="time" value={form.start_time} onChange={(e) => setF('start_time', e.target.value)} />
                <Input label="End time" type="time" value={form.end_time} onChange={(e) => setF('end_time', e.target.value)} />
                <Input label="Check-in opens at (optional)" type="datetime-local" value={form.check_in_opens_at} onChange={(e) => setF('check_in_opens_at', e.target.value)} />
                <Input label="Check-in closes at (optional)" type="datetime-local" value={form.check_in_closes_at} onChange={(e) => setF('check_in_closes_at', e.target.value)} />
                <div className="md:col-span-2"><Input label="Topic/description" value={form.topic_or_description} onChange={(e) => setF('topic_or_description', e.target.value)} /></div>
                <div className="md:col-span-2"><Textarea label="Notes" value={form.notes} onChange={(e) => setF('notes', e.target.value)} /></div>
                {createM.error && <div className="md:col-span-2 text-sm text-rose-600">{errMsg(createM.error)}</div>}
                <div className="md:col-span-2"><Button type="submit" disabled={createM.isPending}>{createM.isPending ? 'Creating...' : 'Create session'}</Button></div>
              </form>
            </Card>
          )}

          <Card title="Attendance sessions" description="Manage sessions you are allowed to access. Lifecycle and geofence checks are enforced by backend.">
            <div className="mb-4 grid gap-3 md:grid-cols-5">
              <Select label="Course" value={filters.course || ''} onChange={(e) => setFilters((f) => ({ ...f, course: e.target.value }))} options={courseOptions} />
              <Select label="Class group" value={filters.class_group || ''} onChange={(e) => setFilters((f) => ({ ...f, class_group: e.target.value }))} options={classGroupOptions} />
              <Select label="Period" value={filters.academic_period || ''} onChange={(e) => setFilters((f) => ({ ...f, academic_period: e.target.value }))} options={periodOptions} />
              <Select label="Status" value={filters.status || ''} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} options={[{ value: '', label: 'All statuses' }, ...SESSION_STATUSES.map((s) => ({ value: s, label: s }))]} />
              <Input label="Date from" type="date" value={filters.date_from || ''} onChange={(e) => setFilters((f) => ({ ...f, date_from: e.target.value }))} />
            </div>
            {sessionsQ.isLoading ? <LoadingState /> : sessionsQ.error ? <DashboardErrorState error={sessionsQ.error} /> : !sessionsQ.data?.results?.length ? <EmptyState title="No sessions" description="No attendance sessions match the current filters." /> : (
              <div className="overflow-auto"><table className="min-w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Course</th><th className="py-2 pr-3">Group</th><th className="py-2 pr-3">Classroom</th><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Geofence</th><th className="py-2 pr-3">Action</th></tr></thead><tbody>
                {sessionsQ.data.results.map((s) => <tr key={s.id} className="border-b last:border-0"><td className="py-2 pr-3">{fmtDate(s.session_date)} {fmtTime(s.start_time)}</td><td className="py-2 pr-3">{s.course_code}</td><td className="py-2 pr-3">{s.class_group_code}</td><td className="py-2 pr-3">{s.classroom_name || '-'}</td><td className="py-2 pr-3"><AttendanceStatusBadge status={s.status} /></td><td className="py-2 pr-3">{s.geofence_required ? 'Required' : 'No'}</td><td className="py-2 pr-3"><Button variant="secondary" onClick={() => { setSelectedId(s.id); setCorrectionReason('') }}>Manage</Button></td></tr>)}
              </tbody></table></div>
            )}
          </Card>
        </>
      )}

      {(canManage || isCR) && selectedId && (
        <Card title={`Session #${selectedId}`} description="Session details, progress, eligible students, check-in attempts, and lifecycle actions.">
          {detailQ.isLoading ? <LoadingState /> : detailQ.error ? <DashboardErrorState error={detailQ.error} /> : selected && (
            <div className="space-y-4">
              <div className="grid gap-3 md:grid-cols-4 text-sm">
                <div><div className="text-slate-500">Course</div><div className="font-medium">{selected.course_code} - {selected.course_name}</div></div>
                <div><div className="text-slate-500">Class / Period</div><div className="font-medium">{selected.class_group_code} / #{selected.academic_period}</div></div>
                <div><div className="text-slate-500">When</div><div className="font-medium">{fmtDate(selected.session_date)} {fmtTime(selected.start_time)}-{fmtTime(selected.end_time)}</div></div>
                <div><div className="text-slate-500">Status</div><div className="font-medium"><AttendanceStatusBadge status={selected.status} /></div></div>
                <div><div className="text-slate-500">Classroom / Geofence</div><div className="font-medium">{selected.classroom_name || selected.classroom_code || '-'} / {selected.geofence_required ? 'Required' : 'Not required'}</div></div>
                <div><div className="text-slate-500">Check-in window</div><div className="font-medium">{fmtDateTime(selected.check_in_opens_at || null)} to {fmtDateTime(selected.check_in_closes_at || null)}</div></div>
                <div><div className="text-slate-500">Lecturer</div><div className="font-medium">{selected.lecturer_username}</div></div>
                <div><div className="text-slate-500">Records</div><div className="font-medium">{selected.records_count}</div></div>
              </div>

              {progressQ.data && <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{[['Eligible',progressQ.data.total_eligible_students],['Checked in',progressQ.data.checked_in_count],['Not checked in',progressQ.data.not_checked_in_count],['Present',progressQ.data.present],['Absent',progressQ.data.absent],['Late/Excused', `${progressQ.data.late}/${progressQ.data.excused}`]].map(([l,v]) => <div key={String(l)} className="rounded-xl border border-slate-200 p-3"><div className="text-xs text-slate-500">{l}</div><div className="text-lg font-semibold">{v as any}</div></div>)}</div>}

              {canManageSelected && <div className="flex flex-wrap gap-2">
                <Button variant="secondary" disabled={openM.isPending} onClick={() => openM.mutate(selected.id)}>Open</Button>
                <Button variant="secondary" disabled={closeM.isPending} onClick={() => closeM.mutate(selected.id)}>Close</Button>
                <Button variant="secondary" disabled={completeM.isPending} onClick={() => completeM.mutate(selected.id)}>Complete</Button>
                <Button variant="secondary" disabled={lockM.isPending} onClick={() => lockM.mutate(selected.id)}>Lock</Button>
                <Button variant="danger" disabled={cancelM.isPending} onClick={() => setCancelId(selected.id)}>Cancel</Button>
                <Button variant="secondary" onClick={() => { void eligibleQ.refetch(); void progressQ.refetch(); void attemptsQ.refetch(); if (eligibleQ.data) loadRows(eligibleQ.data) }}>Refresh</Button>
              </div>}
              {(openM.error || closeM.error || completeM.error || lockM.error || cancelM.error) && <div className="text-sm text-rose-600">{errMsg(openM.error || closeM.error || completeM.error || lockM.error || cancelM.error)}</div>}

              <div>
                <div className="mb-2 flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-slate-900">Eligible students / manual correction</h3><Button variant="secondary" onClick={() => eligibleQ.data && loadRows(eligibleQ.data)}>Load current statuses</Button></div>
                {eligibleQ.isLoading ? <LoadingState label="Loading eligible students..." /> : eligibleQ.error ? <DashboardErrorState error={eligibleQ.error} /> : !eligibleQ.data?.length ? <EmptyState title="No eligible students" description="No enrolled students were returned for this session." /> : (
                  <div className="space-y-3">
                    {selected.status === 'COMPLETED' && canManageSelected && <Input label="Correction reason (required for completed-session corrections)" value={correctionReason} onChange={(e) => setCorrectionReason(e.target.value)} placeholder="Reason for correction" />}
                    <div className="overflow-auto"><table className="min-w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Reg no</th><th className="py-2 pr-3">Current</th><th className="py-2 pr-3">Source</th><th className="py-2 pr-3">Mark</th><th className="py-2 pr-3">Remarks</th></tr></thead><tbody>
                      {eligibleQ.data.map((s) => (
                        <tr key={s.student_id} className="border-b last:border-0"><td className="py-2 pr-3">{s.full_name || s.username}<div className="text-xs text-slate-500">{s.username}</div></td><td className="py-2 pr-3">{s.registration_number || '-'}</td><td className="py-2 pr-3">{s.attendance_status ? <AttendanceStatusBadge status={s.attendance_status} /> : <span className="text-slate-400">Not marked</span>}<div className="text-xs text-slate-500">{fmtDateTime(s.checked_in_at || null)}</div></td><td className="py-2 pr-3">{s.source || '-'}</td>
                          <td className="py-2 pr-3"><select className="rounded-lg border border-slate-300 px-2 py-1" value={markRows[s.student_id]?.status ?? s.attendance_status ?? 'PRESENT'} onChange={(e) => setRow(s.student_id, { status: e.target.value })} disabled={!canManageSelected || selected.status === 'LOCKED' || selected.status === 'CANCELLED' || selected.status === 'DRAFT'}>{RECORD_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}</select></td>
                          <td className="py-2 pr-3"><input className="w-full rounded-lg border border-slate-300 px-2 py-1" value={markRows[s.student_id]?.remarks ?? s.remarks ?? ''} onChange={(e) => setRow(s.student_id, { remarks: e.target.value })} disabled={!canManageSelected || selected.status === 'LOCKED' || selected.status === 'CANCELLED' || selected.status === 'DRAFT'} /></td></tr>
                      ))}
                    </tbody></table></div>
                    {markM.error && <div className="text-sm text-rose-600">{errMsg(markM.error)}</div>}
                    {canManageSelected && <div className="flex gap-2"><Button onClick={() => void submitMark()} disabled={markM.isPending || selected.status === 'LOCKED' || selected.status === 'CANCELLED' || selected.status === 'DRAFT'}>{markM.isPending ? 'Saving...' : 'Save attendance'}</Button><span className="self-center text-xs text-slate-500">Manual marking/corrections are for authorized staff; students self-check-in via GPS.</span></div>}
                  </div>
                )}
              </div>

              {canManageSelected && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-900">Check-in attempts (audit)</h3>
                  {attemptsQ.isLoading ? <LoadingState label="Loading attempts..." /> : attemptsQ.error ? <DashboardErrorState error={attemptsQ.error} /> : !attemptsQ.data?.length ? <EmptyState title="No attempts" description="No check-in attempts recorded for this session." /> : (
                    <div className="overflow-auto"><table className="min-w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Student</th><th className="py-2 pr-3">Result</th><th className="py-2 pr-3">Reason</th><th className="py-2 pr-3">Accuracy</th><th className="py-2 pr-3">Distance</th></tr></thead><tbody>
                      {attemptsQ.data.map((a) => <tr key={a.id} className="border-b last:border-0"><td className="py-2 pr-3">{fmtDateTime(a.attempted_at)}</td><td className="py-2 pr-3">{a.student_username}</td><td className="py-2 pr-3">{a.result}</td><td className="py-2 pr-3">{a.failure_reason || a.failure_detail || '-'}</td><td className="py-2 pr-3">{a.gps_accuracy_m ?? '-'} m</td><td className="py-2 pr-3">{a.distance_from_center_m ?? '-'} m</td></tr>)}
                    </tbody></table></div>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      )}

      {(canManage || isCR) && (
        <Card title="Attendance reports" description="Reports use verified backend report endpoint. Access is role-restricted by backend.">
          <div className="grid gap-3 md:grid-cols-5">
            <Select label="Report type" value={reportType} onChange={(e) => { setReportType(e.target.value as any); setRunReport(false) }} options={[{ value: 'course', label: 'Course report' }, { value: 'class-group', label: 'Class group report' }, { value: 'student', label: 'Student report' }]} />
            <Select label="Course" value={reportParams.course || ''} onChange={(e) => setReportParams((p) => ({ ...p, course: e.target.value }))} options={[{ value: '', label: 'Select course' }, ...(coursesQ.data?.results || []).map((c) => ({ value: String(c.id), label: `${c.code}` }))]} />
            <Select label="Class group" value={reportParams.class_group || ''} onChange={(e) => setReportParams((p) => ({ ...p, class_group: e.target.value }))} options={[{ value: '', label: 'Select class group' }, ...(classGroupsQ.data?.results || []).map((g) => ({ value: String(g.id), label: g.group_code }))]} />
            <Select label="Academic period" value={reportParams.academic_period || ''} onChange={(e) => setReportParams((p) => ({ ...p, academic_period: e.target.value }))} options={[{ value: '', label: 'Select period' }, ...(periodsQ.data?.results || []).map((p) => ({ value: String(p.id), label: p.name }))]} />
            <Input label="Student ID (student report)" value={reportParams.student_id || ''} onChange={(e) => setReportParams((p) => ({ ...p, student_id: e.target.value }))} />
          </div>
          <div className="mt-3 flex gap-2"><Button onClick={() => setRunReport(true)}>Run report</Button>{runReport && <Button variant="secondary" onClick={() => setRunReport(false)}>Clear</Button>}</div>
          <div className="mt-4">{reportQ.isLoading ? <LoadingState /> : reportQ.error ? <DashboardErrorState error={reportQ.error} /> : reportQ.data ? <pre className="overflow-auto rounded-xl bg-slate-50 p-4 text-xs text-slate-700">{JSON.stringify(reportQ.data, null, 2)}</pre> : <p className="text-sm text-slate-500">Choose filters and run a report.</p>}</div>
        </Card>
      )}

      {!isStudent && !canManage && !isCR && <EmptyState title="Attendance unavailable" description="Your account does not have a verified attendance role." />}

      <Dialog open={cancelId !== null} title="Cancel attendance session" description="Cancellation is recorded by backend. Provide a reason." onClose={() => { setCancelId(null); setCancelReason('') }} actions={<><Button variant="secondary" onClick={() => { setCancelId(null); setCancelReason('') }}>Close</Button><Button variant="danger" disabled={cancelM.isPending || !cancelReason.trim()} onClick={() => { if (cancelId === null) return; cancelM.mutate({ id: cancelId, reason: cancelReason }, { onSuccess: () => { setCancelId(null); setCancelReason(''); if (selectedId === cancelId) void detailQ.refetch() } }) }}>{cancelM.isPending ? 'Cancelling...' : 'Cancel session'}</Button></>}>
        <label className="block text-sm font-medium text-slate-700">Cancellation reason</label>
        <textarea className="mt-2 w-full rounded-xl border border-slate-300 p-2 text-sm" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
      </Dialog>
    </div>
  )
}
export default AttendancePage
