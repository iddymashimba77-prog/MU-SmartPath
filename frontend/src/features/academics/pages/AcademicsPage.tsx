import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { PageContainer } from '@/components/ui/PageContainer'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { StatusPill } from '@/components/ui/StatusPill'
import { SearchInput } from '@/components/ui/SearchInput'
import { useAuth } from '@/hooks/useAuth'
import { toApiError } from '@/lib/api/errors'
import { academicsApi } from '../services/academicsApi'
import { useAcademicPeriods, useCampuses, useClassGroups, useCourses, useDepartments, useEnrolments, useFaculties, useInvalidateAcademics, useLecturerAssignments, useProgrammes } from '../hooks/useAcademics'
import { AcademicDataTable, type Column } from '../components/AcademicDataTable'
import { assignmentSchema, campusSchema, classGroupSchema, courseSchema, departmentSchema, enrolmentSchema, facultySchema, periodSchema, programmeSchema } from '../schemas'
import type { AcademicPeriod, Campus, ClassGroup, Course, Department, Faculty, LecturerCourseAssignment, Programme, StudentCourseEnrolment } from '../types'

type Tab = 'structure' | 'periods' | 'courses' | 'classes' | 'enrolments' | 'assignments'

function boolPill(active: boolean) { return <StatusPill tone={active ? 'success' : 'neutral'}>{active ? 'Active' : 'Inactive'}</StatusPill> }
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <label className="block space-y-1.5"><span className="text-sm font-medium text-ink-soft">{label}</span>{children}{error ? <p className="text-xs text-danger">{error}</p> : null}</label>
}
function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <label className="flex items-center gap-2 text-sm text-ink-soft"><input checked={checked} onChange={(e) => onChange(e.target.checked)} type="checkbox" className="h-4 w-4 rounded border-line" />{label}</label>
}

export function AcademicsPage() {
  const { hasRole } = useAuth()
  const isAdmin = hasRole('ADMIN')
  const [tab, setTab] = useState<Tab>('structure')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<{ kind: string; record?: any } | null>(null)
  const invalidate = useInvalidateAcademics()
  const params = search ? { search } : undefined

  const campuses = useCampuses(params)
  const faculties = useFaculties(params)
  const departments = useDepartments(params)
  const programmes = useProgrammes(params)
  const periods = useAcademicPeriods(params)
  const courses = useCourses(params)
  const classGroups = useClassGroups(params)
  const enrolments = useEnrolments(params)
  const assignments = useLecturerAssignments(params)

  const close = () => setDialog(null)
  const onSuccess = async () => { await invalidate(); close() }

  const tabs: { key: Tab; label: string; show: boolean }[] = [
    { key: 'structure', label: 'Structure', show: true },
    { key: 'periods', label: 'Academic periods', show: true },
    { key: 'courses', label: 'Courses', show: true },
    { key: 'classes', label: 'Class groups', show: true },
    { key: 'enrolments', label: 'Enrolments', show: true },
    { key: 'assignments', label: 'Lecturer assignments', show: hasRole('ADMIN') || hasRole('LECTURER') },
  ]

  return (
    <PageContainer
      title="Academics"
      description="Academic structure, periods, courses, class groups, enrolments, and lecturer assignments backed by verified backend endpoints."
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {tabs.filter((t) => t.show).map((t) => (
              <Button key={t.key} onClick={() => setTab(t.key)} size="sm" variant={tab === t.key ? 'primary' : 'secondary'}>{t.label}</Button>
            ))}
          </div>
          <div className="max-w-sm">
            <SearchInput label="Search" onClear={() => setSearch('')} onChange={(e) => setSearch(e.target.value)} placeholder="Search by supported fields" value={search} />
          </div>
          {!isAdmin ? <p className="text-sm text-ink-muted">You have read access to this module. Create/update actions are available to administrators only where the backend allows.</p> : null}
        </Card>

        {tab === 'structure' ? (
          <div className="space-y-5">
            <StructureBlock<Campus> title="Campuses" rows={campuses.data?.results ?? []} isLoading={campuses.isLoading} error={campuses.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'campus' })} onEdit={(r) => setDialog({ kind: 'campus', record: r })}
              columns={[{ key: 'name', header: 'Name', render: (r) => r.name }, { key: 'code', header: 'Code', render: (r) => r.code }, { key: 'address', header: 'Address', render: (r) => r.address || '—' }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} />
            <StructureBlock<Faculty> title="Faculties" rows={faculties.data?.results ?? []} isLoading={faculties.isLoading} error={faculties.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'faculty' })} onEdit={(r) => setDialog({ kind: 'faculty', record: r })}
              columns={[{ key: 'name', header: 'Name', render: (r) => r.name }, { key: 'code', header: 'Code', render: (r) => r.code }, { key: 'campus', header: 'Campus ID', render: (r) => r.campus }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} />
            <StructureBlock<Department> title="Departments" rows={departments.data?.results ?? []} isLoading={departments.isLoading} error={departments.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'department' })} onEdit={(r) => setDialog({ kind: 'department', record: r })}
              columns={[{ key: 'name', header: 'Name', render: (r) => r.name }, { key: 'code', header: 'Code', render: (r) => r.code }, { key: 'faculty', header: 'Faculty ID', render: (r) => r.faculty }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} />
            <StructureBlock<Programme> title="Programmes" rows={programmes.data?.results ?? []} isLoading={programmes.isLoading} error={programmes.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'programme' })} onEdit={(r) => setDialog({ kind: 'programme', record: r })}
              columns={[{ key: 'name', header: 'Name', render: (r) => r.name }, { key: 'code', header: 'Code', render: (r) => r.code }, { key: 'department', header: 'Department ID', render: (r) => r.department }, { key: 'duration', header: 'Years', render: (r) => r.duration_years }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} />
          </div>
        ) : null}

        {tab === 'periods' ? <AcademicDataTable<AcademicPeriod> title="Academic periods" rows={periods.data?.results ?? []} isLoading={periods.isLoading} error={periods.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'period' })} onEdit={(r) => setDialog({ kind: 'period', record: r })} addLabel="Add period"
          columns={[{ key: 'name', header: 'Name', render: (r) => r.name }, { key: 'year', header: 'Academic year', render: (r) => r.academic_year }, { key: 'type', header: 'Type', render: (r) => r.period_type }, { key: 'dates', header: 'Dates', render: (r) => `${r.start_date} to ${r.end_date}` }, { key: 'current', header: 'Current', render: (r) => r.is_current ? <StatusPill tone="info">Current</StatusPill> : '—' }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} /> : null}

        {tab === 'courses' ? <AcademicDataTable<Course> title="Courses" rows={courses.data?.results ?? []} isLoading={courses.isLoading} error={courses.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'course' })} onEdit={(r) => setDialog({ kind: 'course', record: r })} addLabel="Add course"
          columns={[{ key: 'code', header: 'Code', render: (r) => r.code }, { key: 'name', header: 'Name', render: (r) => r.name }, { key: 'department', header: 'Department ID', render: (r) => r.department }, { key: 'credits', header: 'Credits', render: (r) => r.credit_units }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} /> : null}

        {tab === 'classes' ? <AcademicDataTable<ClassGroup> title="Class groups" rows={classGroups.data?.results ?? []} isLoading={classGroups.isLoading} error={classGroups.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'classGroup' })} onEdit={(r) => setDialog({ kind: 'classGroup', record: r })} addLabel="Add class group"
          columns={[{ key: 'code', header: 'Code', render: (r) => r.group_code }, { key: 'name', header: 'Name', render: (r) => r.name }, { key: 'programme', header: 'Programme ID', render: (r) => r.programme }, { key: 'period', header: 'Period ID', render: (r) => r.academic_period }, { key: 'year', header: 'Year', render: (r) => r.year_of_study }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} /> : null}

        {tab === 'enrolments' ? <AcademicDataTable<StudentCourseEnrolment> title="Student course enrolments" rows={enrolments.data?.results ?? []} isLoading={enrolments.isLoading} error={enrolments.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'enrolment' })} onEdit={(r) => setDialog({ kind: 'enrolment', record: r })} addLabel="Add enrolment"
          columns={[{ key: 'student', header: 'Student ID', render: (r) => r.student }, { key: 'course', header: 'Course ID', render: (r) => r.course }, { key: 'period', header: 'Period ID', render: (r) => r.academic_period }, { key: 'class', header: 'Class group ID', render: (r) => r.class_group }, { key: 'enrolled', header: 'Enrolled at', render: (r) => new Date(r.enrolled_at).toLocaleString() }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} /> : null}

        {tab === 'assignments' ? <AcademicDataTable<LecturerCourseAssignment> title="Lecturer course assignments" rows={assignments.data?.results ?? []} isLoading={assignments.isLoading} error={assignments.error} canManage={!!isAdmin} onAdd={() => setDialog({ kind: 'assignment' })} onEdit={(r) => setDialog({ kind: 'assignment', record: r })} addLabel="Add assignment"
          columns={[{ key: 'lecturer', header: 'Lecturer ID', render: (r) => r.lecturer }, { key: 'course', header: 'Course ID', render: (r) => r.course }, { key: 'period', header: 'Period ID', render: (r) => r.academic_period }, { key: 'class', header: 'Class group ID', render: (r) => r.class_group }, { key: 'assigned', header: 'Assigned at', render: (r) => new Date(r.assigned_at).toLocaleString() }, { key: 'status', header: 'Status', render: (r) => boolPill(r.is_active) }]} /> : null}
      </div>

      {dialog?.kind === 'campus' ? <CampusDialog record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'faculty' ? <FacultyDialog campuses={campuses.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'department' ? <DepartmentDialog faculties={faculties.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'programme' ? <ProgrammeDialog departments={departments.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'period' ? <PeriodDialog record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'course' ? <CourseDialog departments={departments.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'classGroup' ? <ClassGroupDialog programmes={programmes.data?.results ?? []} periods={periods.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'enrolment' ? <EnrolmentDialog courses={courses.data?.results ?? []} periods={periods.data?.results ?? []} classGroups={classGroups.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
      {dialog?.kind === 'assignment' ? <AssignmentDialog courses={courses.data?.results ?? []} periods={periods.data?.results ?? []} classGroups={classGroups.data?.results ?? []} record={dialog.record} onClose={close} onSuccess={onSuccess} /> : null}
    </PageContainer>
  )
}

function StructureBlock<T extends { id: number }>(props: { title: string; rows: T[]; isLoading: boolean; error: unknown; canManage: boolean; onAdd: () => void; onEdit: (r: T) => void; columns: Column<T>[] }) {
  return <AcademicDataTable {...props} addLabel={`Add ${props.title.toLowerCase().replace(/s$/, '')}`} />
}

function useSave<T>({ id, create, patch, onSuccess }: { id?: number; create: (p: any) => Promise<T>; patch: (id: number, p: any) => Promise<T>; onSuccess: () => Promise<void> }) {
  return useMutation({
    mutationFn: (payload: any) => (id ? patch(id, payload) : create(payload)),
    onSuccess,
  })
}

function ErrorText({ error }: { error: unknown }) {
  if (!error) return null
  return <p className="text-sm text-danger" role="alert">{toApiError(error).message || 'Unable to save record.'}</p>
}

function CampusDialog({ record, onClose, onSuccess }: { record?: Campus; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(campusSchema), defaultValues: { name: record?.name ?? '', code: record?.code ?? '', address: record?.address ?? '', is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createCampus, patch: academicsApi.updateCampus, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Manage a campus record." onClose={onClose} open title={record ? 'Edit campus' : 'Add campus'}>
    <div className="space-y-4"><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Address"><Textarea {...form.register('address')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function FacultyDialog({ record, campuses, onClose, onSuccess }: { record?: Faculty; campuses: Campus[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(facultySchema), defaultValues: { campus: record?.campus ?? (campuses[0]?.id ?? 0), name: record?.name ?? '', code: record?.code ?? '', description: record?.description ?? '', is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createFaculty, patch: academicsApi.updateFaculty, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Faculty belongs to a campus." onClose={onClose} open title={record ? 'Edit faculty' : 'Add faculty'}>
    <div className="space-y-4"><Field label="Campus" error={form.formState.errors.campus?.message as string | undefined}><Select {...form.register('campus')}><option value="">Select campus</option>{campuses.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.code})</option>)}</Select></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Description"><Textarea {...form.register('description')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function DepartmentDialog({ record, faculties, onClose, onSuccess }: { record?: Department; faculties: Faculty[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(departmentSchema), defaultValues: { faculty: record?.faculty ?? (faculties[0]?.id ?? 0), name: record?.name ?? '', code: record?.code ?? '', description: record?.description ?? '', is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createDepartment, patch: academicsApi.updateDepartment, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Department belongs to a faculty." onClose={onClose} open title={record ? 'Edit department' : 'Add department'}>
    <div className="space-y-4"><Field label="Faculty" error={form.formState.errors.faculty?.message as string | undefined}><Select {...form.register('faculty')}><option value="">Select faculty</option>{faculties.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.code})</option>)}</Select></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Description"><Textarea {...form.register('description')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function ProgrammeDialog({ record, departments, onClose, onSuccess }: { record?: Programme; departments: Department[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(programmeSchema), defaultValues: { department: record?.department ?? (departments[0]?.id ?? 0), name: record?.name ?? '', code: record?.code ?? '', description: record?.description ?? '', duration_years: record?.duration_years ?? 3, is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createProgramme, patch: academicsApi.updateProgramme, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Programme belongs to a department." onClose={onClose} open title={record ? 'Edit programme' : 'Add programme'}>
    <div className="space-y-4"><Field label="Department" error={form.formState.errors.department?.message as string | undefined}><Select {...form.register('department')}><option value="">Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Duration (years)" error={form.formState.errors.duration_years?.message as string | undefined}><Input type="number" min={1} {...form.register('duration_years')} /></Field><Field label="Description"><Textarea {...form.register('description')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function PeriodDialog({ record, onClose, onSuccess }: { record?: AcademicPeriod; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(periodSchema), defaultValues: { name: record?.name ?? '', academic_year: record?.academic_year ?? '', period_type: record?.period_type ?? 'SEMESTER', start_date: record?.start_date ?? '', end_date: record?.end_date ?? '', is_current: record?.is_current ?? false, is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createAcademicPeriod, patch: academicsApi.updateAcademicPeriod, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Manage academic period." onClose={onClose} open title={record ? 'Edit period' : 'Add period'}>
    <div className="space-y-4"><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Academic year" error={form.formState.errors.academic_year?.message as string | undefined}><Input placeholder="2025/2026" {...form.register('academic_year')} /></Field><Field label="Period type"><Select {...form.register('period_type')}><option value="SEMESTER">Semester</option><option value="TRIMESTER">Trimester</option><option value="QUARTER">Quarter</option><option value="ANNUAL">Annual</option></Select></Field><Field label="Start date" error={form.formState.errors.start_date?.message as string | undefined}><Input type="date" {...form.register('start_date')} /></Field><Field label="End date" error={form.formState.errors.end_date?.message as string | undefined}><Input type="date" {...form.register('end_date')} /></Field><Check label="Current period" checked={form.watch('is_current')} onChange={(v) => form.setValue('is_current', v)} /><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function CourseDialog({ record, departments, onClose, onSuccess }: { record?: Course; departments: Department[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(courseSchema), defaultValues: { department: record?.department ?? (departments[0]?.id ?? 0), name: record?.name ?? '', code: record?.code ?? '', description: record?.description ?? '', credit_units: record?.credit_units ?? 3, is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createCourse, patch: academicsApi.updateCourse, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Course belongs to a department." onClose={onClose} open title={record ? 'Edit course' : 'Add course'}>
    <div className="space-y-4"><Field label="Department" error={form.formState.errors.department?.message as string | undefined}><Select {...form.register('department')}><option value="">Select department</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.code})</option>)}</Select></Field><Field label="Code" error={form.formState.errors.code?.message as string | undefined}><Input {...form.register('code')} /></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Credit units" error={form.formState.errors.credit_units?.message as string | undefined}><Input type="number" min={0} {...form.register('credit_units')} /></Field><Field label="Description"><Textarea {...form.register('description')} rows={3} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function ClassGroupDialog({ record, programmes, periods, onClose, onSuccess }: { record?: ClassGroup; programmes: Programme[]; periods: AcademicPeriod[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(classGroupSchema), defaultValues: { programme: record?.programme ?? (programmes[0]?.id ?? 0), academic_period: record?.academic_period ?? (periods[0]?.id ?? 0), name: record?.name ?? '', year_of_study: record?.year_of_study ?? 1, group_code: record?.group_code ?? '', is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createClassGroup, patch: academicsApi.updateClassGroup, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Class group belongs to a programme and academic period." onClose={onClose} open title={record ? 'Edit class group' : 'Add class group'}>
    <div className="space-y-4"><Field label="Programme" error={form.formState.errors.programme?.message as string | undefined}><Select {...form.register('programme')}><option value="">Select programme</option>{programmes.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.code})</option>)}</Select></Field><Field label="Academic period" error={form.formState.errors.academic_period?.message as string | undefined}><Select {...form.register('academic_period')}><option value="">Select period</option>{periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}</Select></Field><Field label="Name" error={form.formState.errors.name?.message as string | undefined}><Input {...form.register('name')} /></Field><Field label="Group code" error={form.formState.errors.group_code?.message as string | undefined}><Input {...form.register('group_code')} /></Field><Field label="Year of study" error={form.formState.errors.year_of_study?.message as string | undefined}><Input type="number" min={1} {...form.register('year_of_study')} /></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function EnrolmentDialog({ record, courses, periods, classGroups, onClose, onSuccess }: { record?: StudentCourseEnrolment; courses: Course[]; periods: AcademicPeriod[]; classGroups: ClassGroup[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(enrolmentSchema), defaultValues: { student: record?.student ?? 0, course: record?.course ?? (courses[0]?.id ?? 0), academic_period: record?.academic_period ?? (periods[0]?.id ?? 0), class_group: record?.class_group ?? (classGroups[0]?.id ?? 0), is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createEnrolment, patch: academicsApi.updateEnrolment, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Create or update a student course enrolment. Student ID must match an existing student profile ID." onClose={onClose} open title={record ? 'Edit enrolment' : 'Add enrolment'}>
    <div className="space-y-4"><Field label="Student profile ID" error={form.formState.errors.student?.message as string | undefined}><Input type="number" min={1} {...form.register('student')} /></Field><Field label="Course" error={form.formState.errors.course?.message as string | undefined}><Select {...form.register('course')}><option value="">Select course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}</Select></Field><Field label="Academic period" error={form.formState.errors.academic_period?.message as string | undefined}><Select {...form.register('academic_period')}><option value="">Select period</option>{periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}</Select></Field><Field label="Class group" error={form.formState.errors.class_group?.message as string | undefined}><Select {...form.register('class_group')}><option value="">Select class group</option>{classGroups.map((g) => <option key={g.id} value={g.id}>{g.group_code} - {g.name}</option>)}</Select></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}

function AssignmentDialog({ record, courses, periods, classGroups, onClose, onSuccess }: { record?: LecturerCourseAssignment; courses: Course[]; periods: AcademicPeriod[]; classGroups: ClassGroup[]; onClose: () => void; onSuccess: () => Promise<void> }) {
  const form = useForm<any>({ resolver: zodResolver(assignmentSchema), defaultValues: { lecturer: record?.lecturer ?? 0, course: record?.course ?? (courses[0]?.id ?? 0), academic_period: record?.academic_period ?? (periods[0]?.id ?? 0), class_group: record?.class_group ?? (classGroups[0]?.id ?? 0), is_active: record?.is_active ?? true } })
  const save = useSave({ id: record?.id, create: academicsApi.createLecturerAssignment, patch: academicsApi.updateLecturerAssignment, onSuccess })
  return <Dialog actions={<><Button onClick={onClose} variant="secondary">Cancel</Button><Button loading={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>Save</Button></>} description="Create or update a lecturer course assignment. Lecturer ID must match an existing staff profile ID." onClose={onClose} open title={record ? 'Edit assignment' : 'Add assignment'}>
    <div className="space-y-4"><Field label="Lecturer (staff profile) ID" error={form.formState.errors.lecturer?.message as string | undefined}><Input type="number" min={1} {...form.register('lecturer')} /></Field><Field label="Course" error={form.formState.errors.course?.message as string | undefined}><Select {...form.register('course')}><option value="">Select course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} - {c.name}</option>)}</Select></Field><Field label="Academic period" error={form.formState.errors.academic_period?.message as string | undefined}><Select {...form.register('academic_period')}><option value="">Select period</option>{periods.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.academic_year})</option>)}</Select></Field><Field label="Class group" error={form.formState.errors.class_group?.message as string | undefined}><Select {...form.register('class_group')}><option value="">Select class group</option>{classGroups.map((g) => <option key={g.id} value={g.id}>{g.group_code} - {g.name}</option>)}</Select></Field><Check label="Active" checked={form.watch('is_active')} onChange={(v) => form.setValue('is_active', v)} /><ErrorText error={save.error} /></div>
  </Dialog>
}
