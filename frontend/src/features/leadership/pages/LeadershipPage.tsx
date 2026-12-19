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
import { StatusPill } from '@/components/ui/StatusPill'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { useAcademicPeriods, useClassGroups, useProgrammes } from '@/features/academics/hooks/useAcademics'
import { useUsers } from '@/features/students/hooks/useStudents'
import { AcademicDataTable } from '@/features/academics/components/AcademicDataTable'
import { useClassRepAssignments, useCreateClassRep, useCreateLeadershipAssignment, useCreatePosition, useLeadershipAssignments, useLeadershipPositions, useUpdateClassRep, useUpdateLeadershipAssignment, useUpdatePosition } from '../hooks/useLeadership'
import { crAssignmentSchema, leadershipAssignmentSchema, positionSchema } from '../schemas'
import type { ClassRepresentativeAssignment, LeadershipAssignment, LeadershipPosition } from '../types'

type Tab = 'positions' | 'leadership' | 'cr'
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) { return <label className="block space-y-1.5"><span className="text-sm font-medium text-ink-soft">{label}</span>{children}{error ? <p className="text-xs text-danger">{error}</p> : null}</label> }
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) { return <label className="flex items-center gap-2 text-sm text-ink-soft"><input checked={checked} onChange={(e) => onChange(e.target.checked)} type="checkbox" className="h-4 w-4 rounded border-line" />{label}</label> }
function Err({ error }: { error: unknown }) { if (!error) return null; return <p className="text-sm text-danger" role="alert">{toApiError(error).message}</p> }
function boolPill(active: boolean) { return <StatusPill tone={active ? 'success' : 'neutral'}>{active ? 'Active' : 'Inactive'}</StatusPill> }

export function LeadershipPage() {
  const { hasRole, user } = useAuth()
  const isAdmin = hasRole('ADMIN')
  const canSeeLeadership = hasRole('ADMIN') || hasRole('OFFICER') || hasRole('CR') || hasRole('LECTURER') || hasRole('STUDENT')
  const [tab, setTab] = useState<Tab>('cr')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [positionFilter, setPositionFilter] = useState('')
  const [classGroupFilter, setClassGroupFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState('')
  const [dialog, setDialog] = useState<{ kind: string; record?: any } | null>(null)
  const [detail, setDetail] = useState<{ kind: string; record: any } | null>(null)

  const positions = useLeadershipPositions()
  const leaderAssignments = useLeadershipAssignments({ position: positionFilter || undefined, is_active: status === '' ? undefined : status === 'active' })
  const crAssignments = useClassRepAssignments({ class_group: classGroupFilter || undefined, academic_period: periodFilter || undefined, is_active: status === '' ? undefined : status === 'active' })
  const classGroups = useClassGroups()
  const periods = useAcademicPeriods()
  const programmes = useProgrammes()
  const users = useUsers(isAdmin ? { page: 1 } : undefined) // admin-only endpoint; others will see error/empty and we fall back to IDs

  const classGroupMap = useMemo(() => new Map((classGroups.data?.results ?? []).map((g) => [g.id, g])), [classGroups.data])
  const periodMap = useMemo(() => new Map((periods.data?.results ?? []).map((p) => [p.id, p])), [periods.data])
  const programmeMap = useMemo(() => new Map((programmes.data?.results ?? []).map((p) => [p.id, p])), [programmes.data])
  const positionMap = useMemo(() => new Map((positions.data?.results ?? []).map((p) => [p.id, p])), [positions.data])
  const userMap = useMemo(() => new Map((users.data?.results ?? []).map((u) => [u.id, u])), [users.data])

  const filteredPositions = useMemo(() => (positions.data?.results ?? []).filter((p) => {
    const q = search.toLowerCase(); return (!q || `${p.name} ${p.code} ${p.description}`.toLowerCase().includes(q)) && (!status || (status === 'active' ? p.is_active : !p.is_active))
  }), [positions.data, search, status])

  const filteredLeadership = useMemo(() => (leaderAssignments.data?.results ?? []).filter((a) => {
    const p = positionMap.get(a.position); const u = userMap.get(a.user)
    const q = search.toLowerCase()
    const matchesQ = !q || `${a.user} ${u?.username ?? ''} ${u?.first_name ?? ''} ${u?.last_name ?? ''} ${p?.name ?? ''} ${p?.code ?? ''}`.toLowerCase().includes(q)
    const matchesStatus = !status || (status === 'active' ? a.is_active : !a.is_active)
    const matchesPosition = !positionFilter || String(a.position) === positionFilter
    const ownOnly = hasRole('CR') || hasRole('STUDENT') ? a.user === user?.id || a.is_active : true
    return matchesQ && matchesStatus && matchesPosition && ownOnly
  }), [leaderAssignments.data, positionMap, userMap, search, status, positionFilter, hasRole, user?.id])

  const filteredCR = useMemo(() => (crAssignments.data?.results ?? []).filter((a) => {
    const g = classGroupMap.get(a.class_group); const u = userMap.get(a.user); const prog = g ? programmeMap.get(g.programme) : undefined
    const q = search.toLowerCase()
    const matchesQ = !q || `${a.user} ${u?.username ?? ''} ${u?.first_name ?? ''} ${u?.last_name ?? ''} ${u?.student_profile?.registration_number ?? ''} ${g?.name ?? ''} ${g?.group_code ?? ''} ${prog?.name ?? ''}`.toLowerCase().includes(q)
    const matchesStatus = !status || (status === 'active' ? a.is_active : !a.is_active)
    const matchesClass = !classGroupFilter || String(a.class_group) === classGroupFilter
    const matchesPeriod = !periodFilter || String(a.academic_period) === periodFilter
    let scoped = true
    if (hasRole('STUDENT')) scoped = !!user?.student_profile?.class_group && a.class_group === user.student_profile.class_group && a.is_active
    else if (hasRole('CR')) scoped = (a.user === user?.id) || (!!user?.student_profile?.class_group && a.class_group === user.student_profile.class_group)
    else if (hasRole('LECTURER') || hasRole('OFFICER')) scoped = a.is_active // backend has no lecturer/officer-to-class scoping; show active only to limit exposure
    return matchesQ && matchesStatus && matchesClass && matchesPeriod && scoped
  }), [crAssignments.data, classGroupMap, userMap, programmeMap, search, status, classGroupFilter, periodFilter, hasRole, user])

  if (!canSeeLeadership) return null

  return (
    <PageContainer title="Leadership & CR management" description="Leadership positions, leadership assignments, and class representative assignments using verified backend endpoints. Student requests remain CR-mediated.">
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['cr','leadership','positions'] as Tab[]).map((t) => <Button key={t} onClick={() => setTab(t)} size="sm" variant={tab===t?'primary':'secondary'}>{t === 'cr' ? 'CR assignments' : t === 'leadership' ? 'Leadership assignments' : 'Positions'}</Button>)}
          </div>
          <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-5">
            <SearchInput label="Search" onClear={() => setSearch('')} onChange={(e) => setSearch(e.target.value)} placeholder="Name, code, user, reg no., class..." value={search} />
            <Select label="Status" onChange={(e) => setStatus(e.target.value)} value={status}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></Select>
            {tab === 'leadership' ? (
              <Select label="Position" onChange={(e) => setPositionFilter(e.target.value)} value={positionFilter}>
                <option value="">All positions</option>
                {(positions.data?.results ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}
              </Select>
            ) : tab === 'cr' ? (
              <>
                <Select label="Class group" onChange={(e) => setClassGroupFilter(e.target.value)} value={classGroupFilter}>
                  <option value="">All class groups</option>
                  {(classGroups.data?.results ?? []).map((g) => <option key={g.id} value={g.id}>{g.group_code} - {g.name}</option>)}
                </Select>
                <Select label="Academic period" onChange={(e) => setPeriodFilter(e.target.value)} value={periodFilter}>
                  <option value="">All periods</option>
                  {(periods.data?.results ?? []).map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}
                </Select>
              </>
            ) : <div className="flex items-end text-xs text-ink-muted">Position/class filters apply on relevant tabs.</div>}
            <div className="flex items-end gap-2">
              <Button onClick={() => { setSearch(''); setStatus(''); setPositionFilter(''); setClassGroupFilter(''); setPeriodFilter('') }} size="sm" variant="secondary">Clear filters</Button>
            </div>
          </div>
          <p className="text-xs text-ink-muted">{isAdmin ? 'Admins can create/update assignments. Other roles have read visibility limited by available backend data.' : 'Read-only view. Admin manages assignments.'}</p>
        </Card>

        {tab === 'positions' ? <AcademicDataTable<LeadershipPosition> title="Leadership positions" rows={filteredPositions} isLoading={positions.isLoading} error={positions.error} canManage={isAdmin} onAdd={() => setDialog({ kind: 'position' })} onEdit={(r) => setDialog({ kind: 'position', record: r })} addLabel="Add position" columns={[
          { key:'name', header:'Position', render:(r)=><button className="text-left font-medium text-accent-dark underline-offset-2 hover:underline" onClick={() => setDetail({ kind:'position', record:r })}>{r.name}</button> },
          { key:'code', header:'Code', render:(r)=>r.code },
          { key:'desc', header:'Description', render:(r)=>r.description || '—' },
          { key:'status', header:'Status', render:(r)=>boolPill(r.is_active) },
        ]} /> : null}

        {tab === 'leadership' ? <AcademicDataTable<LeadershipAssignment> title="Leadership assignments" rows={filteredLeadership} isLoading={leaderAssignments.isLoading} error={leaderAssignments.error} canManage={isAdmin} onAdd={() => setDialog({ kind: 'leadership' })} onEdit={(r) => setDialog({ kind: 'leadership', record: r })} addLabel="Add assignment" columns={[
          { key:'user', header:'User', render:(r)=>{ const u=userMap.get(r.user); return <button className="text-left text-accent-dark underline-offset-2 hover:underline" onClick={() => setDetail({ kind:'leadership', record:r })}>{u ? `${u.first_name} ${u.last_name}`.trim() || u.username : `User #${r.user}`}</button> } },
          { key:'position', header:'Position', render:(r)=>positionMap.get(r.position)?.name ?? `#${r.position}` },
          { key:'start', header:'Start', render:(r)=>r.start_date },
          { key:'end', header:'End', render:(r)=>r.end_date || '—' },
          { key:'status', header:'Status', render:(r)=>boolPill(r.is_active) },
        ]} /> : null}

        {tab === 'cr' ? <AcademicDataTable<ClassRepresentativeAssignment> title="Class representative assignments" rows={filteredCR} isLoading={crAssignments.isLoading} error={crAssignments.error} canManage={isAdmin} onAdd={() => setDialog({ kind: 'cr' })} onEdit={(r) => setDialog({ kind: 'cr', record: r })} addLabel="Assign CR" columns={[
          { key:'cr', header:'CR', render:(r)=>{ const u=userMap.get(r.user); return <button className="text-left text-accent-dark underline-offset-2 hover:underline" onClick={() => setDetail({ kind:'cr', record:r })}>{u ? `${u.first_name} ${u.last_name}`.trim() || u.username : `User #${r.user}`}</button> } },
          { key:'reg', header:'Reg no.', render:(r)=>userMap.get(r.user)?.student_profile?.registration_number ?? '—' },
          { key:'class', header:'Class group', render:(r)=>{ const g=classGroupMap.get(r.class_group); return g ? `${g.group_code} (${g.name})` : `#${r.class_group}` } },
          { key:'period', header:'Academic period', render:(r)=>{ const p=periodMap.get(r.academic_period); return p ? `${p.name} ${p.academic_year}` : `#${r.academic_period}` } },
          { key:'dates', header:'Service period', render:(r)=>`${r.start_date} → ${r.end_date || 'present'}` },
          { key:'status', header:'Status', render:(r)=>boolPill(r.is_active) },
        ]} /> : null}

        {!isAdmin && users.error ? <p className="text-xs text-ink-muted">User names/registration numbers may be unavailable because `/api/v1/users/` is admin-only. IDs are shown from verified leadership records.</p> : null}
      </div>

      {dialog?.kind === 'position' ? <PositionDialog record={dialog.record} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'leadership' ? <LeadershipAssignmentDialog positions={positions.data?.results ?? []} record={dialog.record} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === 'cr' ? <CRAssignmentDialog classGroups={classGroups.data?.results ?? []} periods={periods.data?.results ?? []} record={dialog.record} onClose={() => setDialog(null)} /> : null}
      {detail ? <DetailDialog detail={detail} onClose={() => setDetail(null)} positionMap={positionMap} classGroupMap={classGroupMap} periodMap={periodMap} userMap={userMap} /> : null}
    </PageContainer>
  )
}

function DetailDialog({ detail, onClose, positionMap, classGroupMap, periodMap, userMap }: any) {
  const r = detail.record
  const u = userMap.get(r.user)
  const title = detail.kind === 'position' ? 'Position details' : detail.kind === 'leadership' ? 'Leadership assignment' : 'CR assignment details'
  return <Dialog actions={<Button onClick={onClose} variant="secondary">Close</Button>} description="Details from verified backend record." onClose={onClose} open title={title}>
    <div className="space-y-2 text-sm">
      {detail.kind === 'position' ? <><Row label="Name" value={r.name} /><Row label="Code" value={r.code} /><Row label="Description" value={r.description || '—'} /><Row label="Active" value={r.is_active ? 'Yes' : 'No'} /></> : null}
      {detail.kind === 'leadership' ? <><Row label="User" value={u ? `${u.first_name} ${u.last_name}`.trim() || u.username : `#${r.user}`} /><Row label="Position" value={positionMap.get(r.position)?.name ?? `#${r.position}`} /><Row label="Start date" value={r.start_date} /><Row label="End date" value={r.end_date || '—'} /><Row label="Active" value={r.is_active ? 'Yes' : 'No'} /></> : null}
      {detail.kind === 'cr' ? <><Row label="CR user" value={u ? `${u.first_name} ${u.last_name}`.trim() || u.username : `#${r.user}`} /><Row label="Registration no." value={u?.student_profile?.registration_number ?? '—'} /><Row label="Class group" value={classGroupMap.get(r.class_group)?.group_code ?? `#${r.class_group}`} /><Row label="Academic period" value={periodMap.get(r.academic_period)?.name ?? `#${r.academic_period}`} /><Row label="Start date" value={r.start_date} /><Row label="End date" value={r.end_date || '—'} /><Row label="Active" value={r.is_active ? 'Yes' : 'No'} /><p className="rounded-xl border border-line bg-surface-alt p-3 text-xs leading-5 text-ink-muted">Workflow: Student → Assigned CR → Responsible Lecturer/Officer → Assigned CR → Student. This module does not replace Requests.</p></> : null}
    </div>
  </Dialog>
}
function Row({ label, value }: { label: string; value: string | number }) { return <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2"><span className="text-ink-muted">{label}</span><span className="text-right font-medium text-ink">{value}</span></div> }

function PositionDialog({ record, onClose }: { record?: LeadershipPosition; onClose: () => void }) {
  const create = useCreatePosition(); const update = useUpdatePosition()
  const form = useForm<any>({ resolver: zodResolver(positionSchema), defaultValues: { code: record?.code ?? '', name: record?.name ?? '', description: record?.description ?? '', is_active: record?.is_active ?? true } })
  const mut = record ? update : create
  const submit = form.handleSubmit((v) => { if (record) { update.mutate({ id: record.id, payload: v }, { onSuccess: onClose }) } else { create.mutate(v, { onSuccess: onClose }) } })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={mut.isPending} onClick={submit}>Save</Button></>} description="Manage leadership position." onClose={onClose} open title={record ? 'Edit position' : 'Add position'}>
    <div className="space-y-4"><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Description"><Textarea {...form.register('description')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><Err error={mut.error} /></div>
  </Dialog>
}

function LeadershipAssignmentDialog({ record, positions, onClose }: { record?: LeadershipAssignment; positions: LeadershipPosition[]; onClose: () => void }) {
  const create = useCreateLeadershipAssignment(); const update = useUpdateLeadershipAssignment()
  const form = useForm<any>({ resolver: zodResolver(leadershipAssignmentSchema), defaultValues: { user: record?.user ?? 0, position: record?.position ?? (positions[0]?.id ?? 0), start_date: record?.start_date ?? '', end_date: record?.end_date ?? '', is_active: record?.is_active ?? true } })
  const mut = record ? update : create
  const submit = form.handleSubmit((v) => {
    const payload = { ...v, end_date: v.end_date || null }
    if (record) {
      update.mutate({ id: record.id, payload }, { onSuccess: onClose })
    } else {
      create.mutate(payload, { onSuccess: onClose })
    }
  })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={mut.isPending} onClick={submit}>Save</Button></>} description="Assign a user to a leadership position. User ID must be an existing user ID (admin-managed)." onClose={onClose} open title={record ? 'Edit leadership assignment' : 'Add leadership assignment'}>
    <div className="space-y-4"><Field label="User ID" error={form.formState.errors.user?.message as string | undefined}><Input type="number" min={1} {...form.register('user')} /></Field><Field label="Position" error={form.formState.errors.position?.message as string | undefined}><Select {...form.register('position')}><option value="">Select position</option>{positions.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</Select></Field><Field label="Start date" error={form.formState.errors.start_date?.message as string | undefined}><Input type="date" {...form.register('start_date')} /></Field><Field label="End date" error={form.formState.errors.end_date?.message as string | undefined}><Input type="date" {...form.register('end_date')} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><Err error={mut.error} /></div>
  </Dialog>
}

function CRAssignmentDialog({ record, classGroups, periods, onClose }: { record?: ClassRepresentativeAssignment; classGroups: any[]; periods: any[]; onClose: () => void }) {
  const create = useCreateClassRep(); const update = useUpdateClassRep()
  const form = useForm<any>({ resolver: zodResolver(crAssignmentSchema), defaultValues: { user: record?.user ?? 0, class_group: record?.class_group ?? (classGroups[0]?.id ?? 0), academic_period: record?.academic_period ?? (periods[0]?.id ?? 0), start_date: record?.start_date ?? '', end_date: record?.end_date ?? '', is_active: record?.is_active ?? true } })
  const mut = record ? update : create
  const submit = form.handleSubmit((v) => {
    if (record?.is_active && v.is_active === false && !window.confirm('Deactivate this CR assignment? This will not transfer confidential request history.')) return
    if (!record && v.is_active && !window.confirm('Create this CR assignment? If an active CR exists for the same class group and period, the backend will reject it.')) return
    const payload = { ...v, end_date: v.end_date || null }
    if (record) {
      update.mutate({ id: record.id, payload }, { onSuccess: onClose })
    } else {
      create.mutate(payload, { onSuccess: onClose })
    }
  })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={mut.isPending} onClick={submit}>Save</Button></>} description="Assign a student user as class representative. Backend validates class-group/period/student constraints and active uniqueness." onClose={onClose} open title={record ? 'Edit CR assignment' : 'Assign CR'}>
    <div className="space-y-4">
      <Field label="Student user ID" error={form.formState.errors.user?.message as string | undefined}><Input type="number" min={1} {...form.register('user')} /></Field>
      <Field label="Class group" error={form.formState.errors.class_group?.message as string | undefined}><Select {...form.register('class_group')}><option value="">Select class group</option>{classGroups.map((g) => <option key={g.id} value={g.id}>{g.group_code} - {g.name}</option>)}</Select></Field>
      <Field label="Academic period" error={form.formState.errors.academic_period?.message as string | undefined}><Select {...form.register('academic_period')}><option value="">Select period</option>{periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}</Select></Field>
      <Field label="Start date" error={form.formState.errors.start_date?.message as string | undefined}><Input type="date" {...form.register('start_date')} /></Field>
      <Field label="End date" error={form.formState.errors.end_date?.message as string | undefined}><Input type="date" {...form.register('end_date')} /></Field>
      <Check label="Active assignment" checked={!!form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} />
      <p className="text-xs leading-5 text-ink-muted">Replacing/deactivating a CR does not modify request content and must not expose confidential historical requests. Requests remain CR-mediated.</p>
      <Err error={mut.error} />
    </div>
  </Dialog>
}
