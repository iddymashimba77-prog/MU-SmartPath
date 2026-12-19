import { useMemo, useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { SearchInput } from '@/components/ui/SearchInput'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { StatusPill } from '@/components/ui/StatusPill'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { useAcademicPeriods, useClassGroups } from '@/features/academics/hooks/useAcademics'
import { useClassRepAssignments } from '@/features/leadership/hooks/useLeadership'
import { RequestStatusBadge } from '../components/RequestStatusBadge'
import { RequestTimeline } from '../components/RequestTimeline'
import { createRequestSchema } from '../schemas'
import { useCreateRequest, useCrReview, useForwardRequest, useRejectRequest, useRequest, useRequestCategories, useRequests, useResolveRequest, useRespondRequest, useReturnToStudent, useStartReview, useUploadRequestAttachment } from '../hooks/useRequests'

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) { return <label className="block space-y-1.5"><span className="text-sm font-medium text-ink-soft">{label}</span>{children}{error ? <p className="text-xs text-danger">{error}</p> : null}</label> }
function Err({ error }: { error: unknown }) { return error ? <p className="text-sm text-danger" role="alert">{toApiError(error).message}</p> : null }

export function RequestsPage() {
  const { hasRole, user } = useAuth()
  const isStudent = hasRole('STUDENT')
  const isCR = hasRole('CR')
  const isStaff = hasRole('LECTURER') || hasRole('OFFICER')
  const isAdmin = hasRole('ADMIN')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [showCreate, setShowCreate] = useState(false)

  const list = useRequests()
  const categories = useRequestCategories()
  const classGroups = useClassGroups()
  const periods = useAcademicPeriods()
  const myCr = useClassRepAssignments(isStudent && user?.student_profile?.class_group ? { class_group: user.student_profile.class_group, is_active: true } : undefined)

  const rows = useMemo(() => (list.data?.results ?? []).filter((r) => {
    const q = search.toLowerCase()
    const matchesQ = !q || `${r.id} ${r.subject} ${r.description} ${r.original_subject} ${r.status} ${r.priority}`.toLowerCase().includes(q)
    const matchesStatus = !status || r.status === status
    return matchesQ && matchesStatus
  }), [list.data, search, status])

  return (
    <PageContainer title="Requests" description="CR-mediated request workflow: Student → Assigned CR → Responsible Lecturer/Officer → Assigned CR → Student. Original student request content is preserved.">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="grid gap-4 md:grid-cols-4">
            <SearchInput label="Search" onClear={() => setSearch('')} onChange={(e) => setSearch(e.target.value)} placeholder="Subject, description, status..." value={search} />
            <Select label="Status" onChange={(e) => setStatus(e.target.value)} value={status}>
              <option value="">All statuses</option>
              {['SUBMITTED_TO_CR','CR_REVIEW','FORWARDED_TO_OFFICER','IN_PROGRESS','RESPONDED','RETURNED_TO_STUDENT','RESOLVED','REJECTED'].map((s) => <option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}
            </Select>
            <div className="flex items-end text-xs text-ink-muted">{isStudent ? 'You can submit requests and track your own requests.' : isCR ? 'Review/forward requests in your CR scope and return official responses.' : isStaff ? 'Review assigned requests and submit official responses.' : isAdmin ? 'Admin visibility across requests.' : ''}</div>
            <div className="flex items-end justify-start md:justify-end">{isStudent ? <Button onClick={() => setShowCreate(true)}>New request</Button> : null}</div>
          </div>
        </Card>

        {isStudent ? <Card className="space-y-2"><h3 className="text-base font-semibold text-ink">Assigned CR routing</h3>
          {user?.student_profile?.class_group ? (
            (myCr.data?.results ?? []).length ? (myCr.data?.results ?? []).slice(0,1).map((a) => <p key={a.id} className="text-sm text-ink-muted">Your request will be routed to active CR user #{a.user} for class group #{a.class_group} (period #{a.academic_period}).</p>) : <p className="text-sm text-warning">No active class representative assignment was found for your class group. Backend will reject submission until an active CR is assigned.</p>
          ) : <p className="text-sm text-warning">Your student profile has no class group. Backend requires a class group for request submission.</p>}
        </Card> : null}

        <Card className="space-y-4">
          <h3 className="text-base font-semibold text-ink">Requests</h3>
          {list.error ? <Err error={list.error} /> : null}
          {list.isLoading ? <LoadingState label="Loading requests..." /> : rows.length === 0 ? <EmptyState description="No requests found for your account/filters." title="No requests" /> : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead><tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted"><th className="px-3 py-2">ID</th><th className="px-3 py-2">Subject</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Submitted</th><th className="px-3 py-2">Action</th></tr></thead>
                <tbody>{rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/70 align-top">
                    <td className="px-3 py-3 text-ink-muted">#{r.id}</td>
                    <td className="px-3 py-3"><div className="font-medium text-ink">{r.subject}</div><div className="mt-1 line-clamp-2 max-w-md text-xs text-ink-muted">{r.description}</div></td>
                    <td className="px-3 py-3"><StatusPill tone={r.priority === 'URGENT' ? 'danger' : r.priority === 'HIGH' ? 'warning' : r.priority === 'LOW' ? 'neutral' : 'info'}>{r.priority}</StatusPill></td>
                    <td className="px-3 py-3"><RequestStatusBadge status={r.status} /></td>
                    <td className="px-3 py-3 text-ink-muted">{new Date(r.submitted_at).toLocaleString()}</td>
                    <td className="px-3 py-3"><Button onClick={() => setSelectedId(r.id)} size="sm" variant="secondary">Open</Button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {showCreate ? <CreateRequestDialog onClose={() => setShowCreate(false)} categories={(categories.data?.results ?? []).filter((c) => c.is_active)} classGroups={classGroups.data?.results ?? []} periods={periods.data?.results ?? []} defaultClassGroup={user?.student_profile?.class_group ?? undefined} /> : null}
      {selectedId ? <RequestDetailDialog id={selectedId} onClose={() => setSelectedId(null)} /> : null}
    </PageContainer>
  )
}

function CreateRequestDialog({ onClose, categories, classGroups, periods, defaultClassGroup }: { onClose: () => void; categories: any[]; classGroups: any[]; periods: any[]; defaultClassGroup?: number }) {
  const create = useCreateRequest()
  const upload = useUploadRequestAttachment()
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const form = useForm<any>({ resolver: zodResolver(createRequestSchema), defaultValues: { category: categories[0]?.id ?? 0, class_group: defaultClassGroup ?? (classGroups[0]?.id ?? 0), academic_period: periods.find((p:any)=>p.is_current)?.id ?? (periods[0]?.id ?? 0), subject: '', description: '', priority: 'NORMAL' } })
  const submit = form.handleSubmit(async (v) => {
    setFileError(null)
    if (file) {
      const allowed = ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document','image/png','image/jpeg','text/plain']
      const extOk = /\.(pdf|doc|docx|png|jpg|jpeg|txt)$/i.test(file.name)
      if (!extOk && !allowed.includes(file.type)) { setFileError('Unsupported file type. Allowed: pdf, doc, docx, png, jpg, jpeg, txt.'); return }
      if (file.size > 5 * 1024 * 1024) { setFileError('File is too large (max 5MB).'); return }
    }
    try {
      const created = await create.mutateAsync(v)
      if (file) await upload.mutateAsync({ id: created.id, file })
      onClose()
    } catch { /* handled below */ }
  })
  const busy = create.isPending || upload.isPending
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={busy} onClick={submit}>Submit request</Button></>} description="Request is submitted to your assigned class representative. Original content cannot be edited after submission." onClose={onClose} open title="New request">
    <div className="space-y-4">
      <Field label="Category" error={form.formState.errors.category?.message as string | undefined}><Select {...form.register('category')}><option value="">Select category</option>{categories.map((c:any)=><option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      <Field label="Class group" error={form.formState.errors.class_group?.message as string | undefined}><Select {...form.register('class_group')}><option value="">Select class group</option>{classGroups.map((g:any)=><option key={g.id} value={g.id}>{g.group_code} - {g.name}</option>)}</Select></Field>
      <Field label="Academic period" error={form.formState.errors.academic_period?.message as string | undefined}><Select {...form.register('academic_period')}><option value="">Select period</option>{periods.map((p:any)=><option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}</Select></Field>
      <Field label="Subject" error={form.formState.errors.subject?.message as string | undefined}><Input {...form.register('subject')} /></Field>
      <Field label="Description" error={form.formState.errors.description?.message as string | undefined}><Textarea rows={5} {...form.register('description')} /></Field>
      <Field label="Priority"><Select {...form.register('priority')}><option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option><option value="URGENT">Urgent</option></Select></Field>
      <Field label="Attachment (optional)"><Input accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" onChange={(e)=>setFile(e.target.files?.[0] ?? null)} type="file" />{fileError ? <p className="text-xs text-danger">{fileError}</p> : null}<p className="text-xs text-ink-muted">Allowed: pdf/doc/docx/png/jpg/jpeg/txt, max 5MB. Uploaded after successful request creation.</p></Field>
      <Err error={create.error || upload.error} />
    </div>
  </Dialog>
}

function RequestDetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { hasRole, user } = useAuth()
  const q = useRequest(id)
  const r = q.data
  const [note, setNote] = useState('')
  const [officerId, setOfficerId] = useState('')
  const [responseText, setResponseText] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const crReview = useCrReview(); const forward = useForwardRequest(); const startReview = useStartReview()
  const respond = useRespondRequest(); const returnToStudent = useReturnToStudent(); const resolve = useResolveRequest(); const reject = useRejectRequest(); const upload = useUploadRequestAttachment()

  const isOwner = r?.student === user?.id
  const isCR = hasRole('CR') && r?.submitted_through_cr === user?.id
  const isResponsible = (hasRole('LECTURER') || hasRole('OFFICER')) && r?.responsible_officer === user?.id
  const isAdmin = hasRole('ADMIN')
  const canCRAct = isCR || isAdmin
  const canOfficerAct = isResponsible || isAdmin

  const busy = crReview.isPending || forward.isPending || startReview.isPending || respond.isPending || returnToStudent.isPending || resolve.isPending || reject.isPending || upload.isPending

  const run = async (fn: () => Promise<unknown>) => { setLocalError(null); try { await fn() } catch (e) { setLocalError(toApiError(e).message) } }

  return <Dialog actions={<Button onClick={onClose} variant="secondary">Close</Button>} description="Request details and workflow actions (backend-authorized)." onClose={onClose} open title={`Request #${id}`}>
    {q.isLoading ? <LoadingState label="Loading request..." /> : q.error ? <Err error={q.error} /> : !r ? <EmptyState description="Request not found." title="Not found" /> : (
      <div className="space-y-5">
        <div className="grid gap-3 md:grid-cols-2 text-sm">
          <div><span className="text-ink-muted">Status</span><div className="mt-1"><RequestStatusBadge status={r.status} /></div></div>
          <div><span className="text-ink-muted">Priority</span><div className="mt-1"><StatusPill tone={r.priority === 'URGENT' ? 'danger' : r.priority === 'HIGH' ? 'warning' : r.priority === 'LOW' ? 'neutral' : 'info'}>{r.priority}</StatusPill></div></div>
          <div><span className="text-ink-muted">Student ID</span><div className="mt-1 font-medium text-ink">{r.student}</div></div>
          <div><span className="text-ink-muted">CR user ID</span><div className="mt-1 font-medium text-ink">{r.submitted_through_cr ?? '—'}</div></div>
          <div><span className="text-ink-muted">Responsible officer/lecturer ID</span><div className="mt-1 font-medium text-ink">{r.responsible_officer ?? '—'}</div></div>
          <div><span className="text-ink-muted">Category / Class / Period</span><div className="mt-1 font-medium text-ink">#{r.category} / #{r.class_group} / #{r.academic_period}</div></div>
        </div>

        <div className="space-y-2"><h4 className="text-sm font-semibold text-ink">Original request (immutable)</h4><div className="rounded-xl border border-line bg-surface-alt p-3"><p className="font-medium text-ink">{r.original_subject || r.subject}</p><p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{r.original_description || r.description}</p></div></div>

        <div className="space-y-2"><h4 className="text-sm font-semibold text-ink">Official responses</h4>
          {r.responses?.length ? r.responses.map((resp) => (
            <div key={resp.id} className="rounded-xl border border-line p-3"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-medium text-ink">{resp.responder_name} (#{resp.responder})</p><p className="text-xs text-ink-muted">{new Date(resp.created_at).toLocaleString()}</p></div><p className="mt-2 whitespace-pre-wrap text-sm text-ink-soft">{resp.response_text}</p><p className="mt-2 text-xs text-ink-muted">{resp.is_visible_to_student ? `Visible to student${resp.returned_at ? ` · returned ${new Date(resp.returned_at).toLocaleString()}` : ''}` : 'Internal until CR returns it to student'}</p></div>
          )) : <p className="text-sm text-ink-muted">{isOwner ? 'No response has been communicated to you yet.' : 'No responses yet.'}</p>}
        </div>

        <div className="space-y-2"><h4 className="text-sm font-semibold text-ink">Attachments</h4>
          {r.attachments?.length ? <ul className="space-y-2">{r.attachments.map((a) => <li key={a.id} className="flex items-center justify-between gap-3 rounded-xl border border-line p-3 text-sm"><span className="min-w-0 truncate text-ink-soft">{a.original_filename}</span><a className="shrink-0 text-accent-dark underline-offset-2 hover:underline" href={a.file} rel="noreferrer" target="_blank">Open</a></li>)}</ul> : <p className="text-sm text-ink-muted">No attachments.</p>}
          {(isOwner || canCRAct || canOfficerAct) ? <div className="flex flex-wrap items-end gap-2"><Input accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.txt" label="Upload attachment" onChange={(e)=>setFile(e.target.files?.[0] ?? null)} type="file" /><Button disabled={!file || busy} loading={upload.isPending} onClick={() => { if(!file) return; const extOk=/\.(pdf|doc|docx|png|jpg|jpeg|txt)$/i.test(file.name); if(!extOk){setLocalError('Unsupported file type.'); return;} if(file.size>5*1024*1024){setLocalError('File too large (max 5MB).'); return;} void run(async()=>{ await upload.mutateAsync({id:r.id,file}); setFile(null) }) }} size="sm" variant="secondary">Upload</Button></div> : null}
        </div>

        <div className="space-y-2"><h4 className="text-sm font-semibold text-ink">Timeline / audit history</h4><RequestTimeline items={r.history ?? []} /></div>

        {(canCRAct || canOfficerAct || (isOwner && r.status === 'RETURNED_TO_STUDENT')) ? <div className="space-y-3 rounded-xl border border-line bg-surface-soft p-4">
          <h4 className="text-sm font-semibold text-ink">Workflow actions</h4>
          <p className="text-xs text-ink-muted">Only backend-authorized transitions are shown/executed. CR forwards original content; officers submit official responses; CR returns response to student.</p>

          {canCRAct && (r.status === 'SUBMITTED_TO_CR' || r.status === 'CR_REVIEW') ? <div className="space-y-2"><Field label="CR note (optional)"><Textarea rows={2} value={note} onChange={(e)=>setNote(e.target.value)} /></Field><div className="flex flex-wrap gap-2"><Button disabled={busy} loading={crReview.isPending} onClick={() => void run(async()=>{ await crReview.mutateAsync({id:r.id, note}) })} size="sm" variant="secondary">Mark reviewed</Button></div></div> : null}
          {canCRAct && (r.status === 'SUBMITTED_TO_CR' || r.status === 'CR_REVIEW') ? <div className="space-y-2"><Field label="Responsible lecturer/officer user ID"><Input min={1} type="number" value={officerId} onChange={(e)=>setOfficerId(e.target.value)} placeholder="e.g. 12" /></Field><Button disabled={busy} loading={forward.isPending} onClick={() => { const n=Number(officerId); if(!Number.isInteger(n)||n<=0){setLocalError('Enter a valid responsible user ID.'); return;} void run(async()=>{ await forward.mutateAsync({id:r.id, responsible_officer_id:n, note}); setOfficerId('') }) }} size="sm">Forward to responsible officer</Button></div> : null}

          {canOfficerAct && r.status === 'FORWARDED_TO_OFFICER' ? <Button disabled={busy} loading={startReview.isPending} onClick={() => void run(async()=>{ await startReview.mutateAsync({id:r.id, note}) })} size="sm" variant="secondary">Start review</Button> : null}
          {canOfficerAct && (r.status === 'FORWARDED_TO_OFFICER' || r.status === 'IN_PROGRESS') ? <div className="space-y-2"><Field label="Official response (lecturer/officer)"><Textarea rows={4} value={responseText} onChange={(e)=>setResponseText(e.target.value)} /></Field><Button disabled={busy} loading={respond.isPending} onClick={() => { if(!responseText.trim()){setLocalError('Response text is required.'); return;} void run(async()=>{ await respond.mutateAsync({id:r.id, response_text:responseText}); setResponseText('') }) }} size="sm">Submit official response</Button></div> : null}

          {canCRAct && r.status === 'RESPONDED' ? <Button disabled={busy} loading={returnToStudent.isPending} onClick={() => void run(async()=>{ await returnToStudent.mutateAsync({id:r.id, note}) })} size="sm">Return response to student</Button> : null}
          {(canCRAct || isOwner || isAdmin) && r.status === 'RETURNED_TO_STUDENT' ? <Button disabled={busy} loading={resolve.isPending} onClick={() => void run(async()=>{ await resolve.mutateAsync({id:r.id, note}) })} size="sm" variant="secondary">Mark resolved</Button> : null}
          {(canCRAct || canOfficerAct) && !['RESOLVED','REJECTED','RETURNED_TO_STUDENT'].includes(r.status) ? <Button disabled={busy} loading={reject.isPending} onClick={() => { if(!window.confirm('Reject this request? This action follows backend workflow rules.')) return; void run(async()=>{ await reject.mutateAsync({id:r.id, note}) }) }} size="sm" variant="danger">Reject</Button> : null}

          {localError ? <p className="text-sm text-danger">{localError}</p> : null}
          <Err error={crReview.error || forward.error || startReview.error || respond.error || returnToStudent.error || resolve.error || reject.error || upload.error} />
        </div> : null}
      </div>
    )}
  </Dialog>
}
