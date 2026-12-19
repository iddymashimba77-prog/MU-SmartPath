import { useEffect, useMemo, useState } from 'react'
import { BookOpen, FileText, GraduationCap, Presentation, Search, FolderOpen } from 'lucide-react'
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
import { useAcademicPeriods } from '@/features/academics/hooks/useAcademics'
import type { LibraryCategory, LibraryMaterial } from '../types'
import { fmtBytes, fmtDate, fmtDateTime, statusTone } from '../utils'
import { libraryApi } from '../services/libraryApi'
import { useArchiveMaterial, useCreateMaterial, useDeleteMaterial, useLibraryCategories, useLibraryMaterials, useMyLibrary, useMyLibraryCourses, usePublishMaterial, useReviewMaterial, useSubmitMaterial, useUnpublishMaterial, useUpdateMaterial, useUploadAttachment } from '../hooks/useLibrary'

const MAX_FILE_SIZE = 20 * 1024 * 1024
const ALLOWED_EXT = ['.pdf', '.ppt', '.pptx', '.doc', '.docx', '.txt']
function errMsg(e: unknown) { const anyE = e as any; const d = anyE?.response?.data; return d?.detail || d?.file?.[0] || d?.course_ids?.[0] || d?.non_field_errors?.[0] || (typeof d === 'string' ? d : null) || anyE?.message || 'Request failed.' }
function iconForCategory(name: string) {
  const n = name.toLowerCase()
  if (n.includes('past paper')) return GraduationCap
  if (n.includes('textbook')) return BookOpen
  if (n.includes('research')) return Search
  if (n.includes('powerpoint')) return Presentation
  if (n.includes('pdf')) return FileText
  return FolderOpen
}

export function LibraryPage() {
  const { hasRole, user } = useAuth()
  const isStudent = hasRole('STUDENT')
  const isLecturer = hasRole('LECTURER')
  const isOfficer = hasRole('OFFICER')
  const isAdmin = hasRole('ADMIN')
  const canManage = isAdmin || isOfficer || isLecturer
  const canReview = isAdmin || isOfficer

  const [selectedCourseId, setSelectedCourseId] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<LibraryMaterial | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editId, setEditId] = useState<number | null>(null)
  const [uploadId, setUploadId] = useState<number | null>(null)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [rejectId, setRejectId] = useState<number | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [downloadCourse, setDownloadCourse] = useState<Record<number, string>>({})
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [downloadError, setDownloadError] = useState<string | null>(null)

  useEffect(() => { const t = setTimeout(() => setSearch(searchInput.trim()), 350); return () => clearTimeout(t) }, [searchInput])

  const categoriesQ = useLibraryCategories()
  const periodsQ = useAcademicPeriods()
  const myCoursesQ = useMyLibraryCourses()

  const studentParams = useMemo(() => {
    const p: Record<string, string | number> = {}
    if (selectedCourseId) p.course = selectedCourseId
    if (search) p.search = search
    if (categoryFilter) p.category = categoryFilter
    return p
  }, [selectedCourseId, search, categoryFilter])

  const staffParams = useMemo(() => {
    const p: Record<string, string | number> = { page }
    if (search) p.search = search
    if (categoryFilter) p.category = categoryFilter
    if (selectedCourseId) p.course = selectedCourseId
    if (statusFilter) p.status = statusFilter
    return p
  }, [page, search, categoryFilter, selectedCourseId, statusFilter])

  // Students must select a course before browsing materials.
  const myLibraryQ = useMyLibrary(studentParams, isStudent && !!selectedCourseId)
  const materialsQ = useLibraryMaterials(staffParams, canManage)

  const createM = useCreateMaterial(); const updateM = useUpdateMaterial(); const deleteM = useDeleteMaterial(); const uploadM = useUploadAttachment()
  const submitM = useSubmitMaterial(); const reviewM = useReviewMaterial(); const publishM = usePublishMaterial(); const unpublishM = useUnpublishMaterial(); const archiveM = useArchiveMaterial()

  const [form, setForm] = useState({ title: '', description: '', category: '', academic_period: '', academic_year: '', course_ids: [] as string[], copyright_info: '', visibility_notes: '' })
  const setF = (k: string, v: string | string[]) => setForm((p) => ({ ...p, [k]: v }))

  const categoryOptions = [{ value: '', label: 'All categories' }, ...((categoriesQ.data?.results || []).map((c) => ({ value: String(c.id), label: c.name })))]
  const periodOptions = [{ value: '', label: 'None' }, ...((periodsQ.data?.results || []).map((p) => ({ value: String(p.id), label: p.name })))]
  const myCourseOptions = (myCoursesQ.data || []).map((c) => ({ value: String(c.id), label: `${c.code} - ${c.name}` }))
  const courseFilterOptions = [{ value: '', label: canManage ? 'All courses' : 'Select course' }, ...myCourseOptions]

  const items = useMemo(() => (isStudent ? (myLibraryQ.data || []) : (materialsQ.data?.results || [])), [isStudent, myLibraryQ.data, materialsQ.data])
  const totalCount = !isStudent ? (materialsQ.data?.count || 0) : items.length
  const pageSize = 20
  const totalPages = !isStudent ? Math.max(1, Math.ceil(totalCount / pageSize)) : 1

  const categories = useMemo(() => (categoriesQ.data?.results || []) as LibraryCategory[], [categoriesQ.data])
  const grouped = useMemo(() => {
    const map = new Map<number, LibraryMaterial[]>()
    for (const c of categories) map.set(c.id, [])
    for (const m of items) {
      const arr = map.get(m.category) || []
      arr.push(m)
      map.set(m.category, arr)
    }
    // include any materials whose category isn't in active list
    const known = new Set(categories.map((c) => c.id))
    const unknown = items.filter((m) => !known.has(m.category))
    return { map, unknown }
  }, [categories, items])

  function openEdit(m: LibraryMaterial) { setEditId(m.id); setShowCreate(true); setForm({ title: m.title, description: m.description || '', category: String(m.category), academic_period: m.academic_period ? String(m.academic_period) : '', academic_year: m.academic_year || '', course_ids: m.course_ids.map(String), copyright_info: m.copyright_info || '', visibility_notes: m.visibility_notes || '' }) }
  function resetForm() { setEditId(null); setForm({ title: '', description: '', category: '', academic_period: '', academic_year: '', course_ids: [], copyright_info: '', visibility_notes: '' }) }
  function clearFilters() { setSearchInput(''); setSearch(''); setCategoryFilter(''); setStatusFilter(''); setPage(1); if (!isStudent) setSelectedCourseId('') }

  async function onSave(e: React.FormEvent) {
    e.preventDefault()
    const payload = { title: form.title, description: form.description, category: Number(form.category), academic_period: form.academic_period ? Number(form.academic_period) : null, academic_year: form.academic_year, course_ids: form.course_ids.map(Number), copyright_info: form.copyright_info, visibility_notes: form.visibility_notes }
    if (editId) await updateM.mutateAsync({ id: editId, payload })
    else await createM.mutateAsync(payload)
    setShowCreate(false); resetForm()
  }

  function onPickUploadFile(file: File | null) {
    setUploadError(null)
    if (!file) { setUploadFile(null); return }
    const ext = `.${file.name.split('.').pop()?.toLowerCase() || ''}`
    if (!ALLOWED_EXT.includes(ext)) { setUploadError(`Unsupported file type. Allowed: ${ALLOWED_EXT.join(', ')}`); setUploadFile(null); return }
    if (file.size > MAX_FILE_SIZE) { setUploadError('File exceeds the 20MB limit.'); setUploadFile(null); return }
    if (file.size <= 0) { setUploadError('File is empty.'); setUploadFile(null); return }
    setUploadFile(file)
  }

  async function onUpload() {
    if (!uploadId || !uploadFile) return
    await uploadM.mutateAsync({ id: uploadId, file: uploadFile }); setUploadId(null); setUploadFile(null); setUploadError(null)
  }

  async function onDownload(attId: number, material: LibraryMaterial) {
    const raw = downloadCourse[attId] || (material.course_ids.length === 1 ? String(material.course_ids[0]) : '') || (isStudent ? selectedCourseId : '')
    if (!raw) { setDownloadError('Select a course context for this download.'); return }
    setDownloadError(null); setDownloadingId(attId)
    try {
      const res = await libraryApi.downloadAttachment(attId, Number(raw))
      const cd = (res.headers?.['content-disposition'] as string | undefined) || (res.headers?.['Content-Disposition'] as string | undefined)
      const name = cd?.match(/filename\*?=(?:UTF-8''|"?)([^";]+)/i)?.[1]
      const filename = name ? decodeURIComponent(name.replace(/"/g, '').trim()) : `material-${attId}`
      const url = window.URL.createObjectURL(res.data as Blob)
      const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); window.URL.revokeObjectURL(url)
    } catch (e) { setDownloadError(errMsg(e)) } finally { setDownloadingId(null) }
  }

  const listQ = isStudent ? myLibraryQ : materialsQ
  const selectedCourse = (myCoursesQ.data || []).find((c) => String(c.id) === selectedCourseId)

  const MaterialCard = ({ m }: { m: LibraryMaterial }) => (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="font-semibold text-slate-900">{m.title}</div>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusTone(m.status)}`}>{m.status}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">{m.category_name}</span>
          </div>
          <div className="mt-1 text-sm text-slate-600">{m.courses_detail?.map((c) => `${c.code}`).join(', ') || 'No course mapping'} {m.academic_year ? `· ${m.academic_year}` : ''}</div>
          <div className="mt-1 text-xs text-slate-500">By {m.uploaded_by_username || `user #${m.uploaded_by}`} · Published/Updated {fmtDate(m.published_at || m.updated_at)} · {m.attachments?.length || 0} attachment(s)</div>
          {m.description && <p className="mt-2 text-sm text-slate-700">{m.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setSelected(m)}>Details</Button>
          {canManage && (isAdmin || isOfficer || m.uploaded_by === user?.id) && ['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(m.status) && <Button variant="secondary" onClick={() => openEdit(m)}>Edit</Button>}
          {canManage && (isAdmin || isOfficer || m.uploaded_by === user?.id) && ['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(m.status) && <Button variant="secondary" onClick={() => { setUploadId(m.id); setUploadFile(null); setUploadError(null); uploadM.reset() }}>Upload</Button>}
          {canManage && (isAdmin || isOfficer || m.uploaded_by === user?.id) && ['DRAFT', 'REJECTED', 'UNPUBLISHED'].includes(m.status) && <Button onClick={() => void submitM.mutateAsync(m.id)} disabled={submitM.isPending}>Submit</Button>}
          {canReview && m.status === 'PENDING_APPROVAL' && <Button onClick={() => void reviewM.mutateAsync({ id: m.id, approve: true })} disabled={reviewM.isPending}>Approve</Button>}
          {canReview && m.status === 'PENDING_APPROVAL' && <Button variant="danger" onClick={() => { setRejectId(m.id); setRejectReason('') }}>Reject</Button>}
          {canReview && (m.status === 'APPROVED' || m.status === 'UNPUBLISHED') && <Button onClick={() => void publishM.mutateAsync(m.id)} disabled={publishM.isPending}>Publish</Button>}
          {canReview && m.status === 'PUBLISHED' && <Button variant="secondary" onClick={() => void unpublishM.mutateAsync(m.id)} disabled={unpublishM.isPending}>Unpublish</Button>}
          {canManage && (isAdmin || isOfficer || m.uploaded_by === user?.id) && m.status !== 'ARCHIVED' && <Button variant="secondary" onClick={() => void archiveM.mutateAsync(m.id)} disabled={archiveM.isPending}>Archive</Button>}
          {(isAdmin || isOfficer) && m.status === 'DRAFT' && <Button variant="danger" onClick={() => { if (confirm('Delete this draft material?')) void deleteM.mutateAsync(m.id) }} disabled={deleteM.isPending}>Delete</Button>}
        </div>
      </div>
      {m.status === 'REJECTED' && m.rejection_reason && <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Rejection reason: {m.rejection_reason}</div>}
      {(m.attachments || []).filter((a) => a.is_active).length > 0 && (
        <div className="mt-3 space-y-2">
          {m.attachments.filter((a) => a.is_active).map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm">
              <div className="text-slate-700"><span className="font-medium">{a.file_name}</span> <span className="text-slate-500">({a.file_format.toUpperCase()}, {fmtBytes(a.file_size)})</span></div>
              <div className="flex items-center gap-2">
                {m.course_ids.length > 1 && <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" value={downloadCourse[a.id] || (isStudent ? selectedCourseId : '')} onChange={(e) => setDownloadCourse((p) => ({ ...p, [a.id]: e.target.value }))}><option value="">Select course</option>{m.courses_detail.map((c) => <option key={c.id} value={String(c.id)}>{c.code}</option>)}</select>}
                <Button variant="secondary" onClick={() => void onDownload(a.id, m)} disabled={downloadingId === a.id}>{downloadingId === a.id ? 'Downloading...' : 'Download'}</Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="space-y-6">
      <PageHeader title="Digital Library" description="Course-based academic learning materials. Students browse published materials for registered courses only; downloads are protected by backend access checks." actions={canManage ? <Button onClick={() => { if (showCreate) { setShowCreate(false); resetForm() } else { resetForm(); setShowCreate(true) } }}>{showCreate ? 'Close' : 'New material'}</Button> : undefined} />

      {isStudent && (
        <Card title="Select a registered course" description="Choose one of your registered courses to view its published learning materials.">
          {myCoursesQ.isLoading ? <LoadingState /> : myCoursesQ.error ? <DashboardErrorState error={myCoursesQ.error} /> : (myCoursesQ.data || []).length === 0 ? <EmptyState title="No registered courses found" description="No entitled courses were returned for your account. Contact administration if this is unexpected." /> : (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {(myCoursesQ.data || []).map((c) => {
                const active = selectedCourseId === String(c.id)
                return (
                  <button key={c.id} type="button" onClick={() => { setSelectedCourseId(String(c.id)); setPage(1) }} className={`rounded-2xl border p-4 text-left transition ${active ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white hover:border-slate-400'}`}>
                    <div className="text-xs font-semibold uppercase tracking-wide opacity-80">Course</div>
                    <div className="mt-1 text-lg font-semibold">{c.code}</div>
                    <div className={`mt-1 text-sm ${active ? 'text-slate-200' : 'text-slate-600'}`}>{c.name}</div>
                  </button>
                )
              })}
            </div>
          )}
        </Card>
      )}

      {canManage && showCreate && (
        <Card title={editId ? `Edit material #${editId}` : 'Create learning material'} description="Upload metadata first, then attach file and submit for review. Backend enforces course assignment/permissions and 20MB file limits.">
          <form onSubmit={onSave} className="grid gap-3 md:grid-cols-2">
            <Input label="Title" value={form.title} onChange={(e) => setF('title', e.target.value)} required />
            <Select label="Category" value={form.category} onChange={(e) => setF('category', e.target.value)} options={[{ value: '', label: 'Select category' }, ...((categoriesQ.data?.results || []).map((c) => ({ value: String(c.id), label: c.name })))]} />
            <Select label="Academic period (optional)" value={form.academic_period} onChange={(e) => setF('academic_period', e.target.value)} options={periodOptions} />
            <Input label="Academic year (optional)" value={form.academic_year} onChange={(e) => setF('academic_year', e.target.value)} placeholder="2025/2026" />
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">Courses (entitled/assigned)</label>
              <div className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
                {myCourseOptions.length === 0 && <div className="text-sm text-slate-500">No courses available for this account.</div>}
                {myCourseOptions.map((c) => {
                  const checked = form.course_ids.includes(c.value)
                  return <label key={c.value} className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={checked} onChange={(e) => setF('course_ids', e.target.checked ? [...form.course_ids, c.value] : form.course_ids.filter((x) => x !== c.value))} />{c.label}</label>
                })}
              </div>
            </div>
            <div className="md:col-span-2"><Textarea label="Description" value={form.description} onChange={(e) => setF('description', e.target.value)} /></div>
            <Input label="Copyright info (optional)" value={form.copyright_info} onChange={(e) => setF('copyright_info', e.target.value)} />
            <Input label="Visibility notes (optional)" value={form.visibility_notes} onChange={(e) => setF('visibility_notes', e.target.value)} />
            {(createM.error || updateM.error) && <div className="md:col-span-2 text-sm text-rose-600">{errMsg(createM.error || updateM.error)}</div>}
            <div className="md:col-span-2 flex gap-2"><Button type="submit" disabled={createM.isPending || updateM.isPending || !form.title || !form.category || form.course_ids.length === 0}>{(createM.isPending || updateM.isPending) ? 'Saving...' : (editId ? 'Update material' : 'Create material')}</Button>{editId && <Button type="button" variant="secondary" onClick={() => { setShowCreate(false); resetForm() }}>Cancel edit</Button>}</div>
          </form>
        </Card>
      )}

      <Card title={isStudent ? (selectedCourse ? `Library: ${selectedCourse.code} - ${selectedCourse.name}` : 'Course learning materials') : 'Library materials management'} description={isStudent ? 'Published materials for the selected registered course, grouped by category.' : 'Manage, review, and publish materials. Backend permissions are authoritative.'}>
        <div className="mb-4 grid gap-3 md:grid-cols-4">
          <Input label="Search" value={searchInput} onChange={(e) => { setSearchInput(e.target.value); setPage(1) }} placeholder="Title or description" />
          <Select label="Category" value={categoryFilter} onChange={(e) => { setCategoryFilter(e.target.value); setPage(1) }} options={categoryOptions} />
          {!isStudent && <Select label="Course" value={selectedCourseId} onChange={(e) => { setSelectedCourseId(e.target.value); setPage(1) }} options={courseFilterOptions} />}
          {canManage && <Select label="Status" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }} options={[{ value: '', label: 'All statuses' }, ...['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED'].map((s) => ({ value: s, label: s }))]} />}
          {isStudent && <div className="flex items-end"><Button variant="secondary" onClick={clearFilters}>Clear filters</Button></div>}
        </div>
        {!isStudent && <div className="mb-4 flex flex-wrap items-center gap-2"><Button variant="secondary" onClick={clearFilters}>Clear filters</Button>{(search || categoryFilter || selectedCourseId || statusFilter) && <span className="text-xs text-slate-500">Active filters applied</span>}</div>}

        {isStudent && !selectedCourseId ? (
          <EmptyState title="Select a course" description="Choose a registered course above to browse its learning materials." />
        ) : listQ.isLoading ? <LoadingState /> : listQ.error ? <DashboardErrorState error={listQ.error} /> : items.length === 0 ? <EmptyState title="No materials found" description={isStudent ? 'No published materials are available for this course/filter selection.' : 'No materials match the current filters.'} /> : (
          <div className="space-y-6">
            {categories.map((cat) => {
              const catItems = grouped.map.get(cat.id) || []
              const Icon = iconForCategory(cat.name)
              return (
                <section key={cat.id} className="space-y-3">
                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-slate-100 p-2 text-slate-700"><Icon size={18} /></div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{cat.name}</h3>
                      <p className="text-xs text-slate-500">{catItems.length} material{catItems.length === 1 ? '' : 's'} {isStudent ? 'available' : 'in current result'}</p>
                    </div>
                  </div>
                  {catItems.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">No materials in this category for the current selection.</div> : <div className="space-y-3">{catItems.map((m) => <MaterialCard key={m.id} m={m} />)}</div>}
                </section>
              )
            })}
            {grouped.unknown.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-3"><div className="rounded-xl bg-slate-100 p-2 text-slate-700"><FolderOpen size={18} /></div><div><h3 className="font-semibold text-slate-900">Other</h3><p className="text-xs text-slate-500">{grouped.unknown.length} material(s)</p></div></div>
                <div className="space-y-3">{grouped.unknown.map((m) => <MaterialCard key={m.id} m={m} />)}</div>
              </section>
            )}
          </div>
        )}

        {!isStudent && totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-200 pt-4 text-sm">
            <div className="text-slate-600">Page {page} of {totalPages} · {totalCount} total</div>
            <div className="flex gap-2"><Button variant="secondary" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>Previous</Button><Button variant="secondary" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>Next</Button></div>
          </div>
        )}

        {downloadError && <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{downloadError}</div>}
        {(submitM.error || reviewM.error || publishM.error || unpublishM.error || archiveM.error || deleteM.error) && <div className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{errMsg(submitM.error || reviewM.error || publishM.error || unpublishM.error || archiveM.error || deleteM.error)}</div>}
      </Card>

      <Dialog open={!!selected} title={selected?.title || 'Material details'} description="Material metadata and approval history." onClose={() => setSelected(null)} actions={<Button variant="secondary" onClick={() => setSelected(null)}>Close</Button>}>
        {selected && (
          <div className="space-y-3 text-sm">
            <div className="grid gap-2 md:grid-cols-2">
              <div><span className="text-slate-500">Category:</span> {selected.category_name}</div>
              <div><span className="text-slate-500">Status:</span> {selected.status}</div>
              <div><span className="text-slate-500">Uploaded by:</span> {selected.uploaded_by_username}</div>
              <div><span className="text-slate-500">Published at:</span> {fmtDateTime(selected.published_at)}</div>
              <div><span className="text-slate-500">Academic year:</span> {selected.academic_year || '-'}</div>
              <div><span className="text-slate-500">Updated:</span> {fmtDateTime(selected.updated_at)}</div>
              <div className="md:col-span-2"><span className="text-slate-500">Courses:</span> {selected.courses_detail.map((c) => `${c.code} - ${c.name}`).join(', ') || '-'}</div>
              <div className="md:col-span-2"><span className="text-slate-500">Description:</span> {selected.description || '-'}</div>
              {selected.copyright_info && <div className="md:col-span-2"><span className="text-slate-500">Copyright:</span> {selected.copyright_info}</div>}
              {selected.visibility_notes && <div className="md:col-span-2"><span className="text-slate-500">Visibility notes:</span> {selected.visibility_notes}</div>}
            </div>
            <div>
              <div className="mb-2 font-medium text-slate-900">Attachments</div>
              {(selected.attachments || []).length === 0 ? <div className="text-slate-500">No attachments.</div> : <div className="space-y-2">{selected.attachments.filter((a) => a.is_active).map((a) => <div key={a.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2"><div><div className="font-medium text-slate-800">{a.file_name}</div><div className="text-slate-500">{a.file_format.toUpperCase()} · {fmtBytes(a.file_size)} · v{a.version}</div></div><Button variant="secondary" onClick={() => void onDownload(a.id, selected)} disabled={downloadingId === a.id}>{downloadingId === a.id ? 'Downloading...' : 'Download'}</Button></div>)}</div>}
            </div>
            <div>
              <div className="mb-2 font-medium text-slate-900">Approval history</div>
              {!(selected.approval_history || []).length ? <div className="text-slate-500">No history yet.</div> : (
                <div className="space-y-2">{(selected.approval_history || []).map((h) => <div key={h.id} className="rounded-xl border border-slate-200 p-3"><div className="font-medium text-slate-800">{h.action} {h.from_status ? `(${h.from_status} → ${h.to_status})` : ''}</div><div className="text-slate-500">{h.actor_username || `User #${h.actor}`} · {fmtDateTime(h.created_at)}</div>{h.reason && <div className="mt-1 text-slate-700">Reason: {h.reason}</div>}</div>)}</div>
              )}
            </div>
          </div>
        )}
      </Dialog>

      <Dialog open={uploadId !== null} title="Upload attachment" description="Allowed: PDF, PPT/PPTX, DOC/DOCX, TXT. Max 20MB. Backend validates type and content." onClose={() => { setUploadId(null); setUploadFile(null); setUploadError(null) }} actions={<><Button variant="secondary" onClick={() => { setUploadId(null); setUploadFile(null); setUploadError(null) }}>Cancel</Button><Button onClick={() => void onUpload()} disabled={!uploadFile || uploadM.isPending}>{uploadM.isPending ? 'Uploading...' : 'Upload'}</Button></>}>
        <div className="space-y-3">
          <input type="file" accept=".pdf,.ppt,.pptx,.doc,.docx,.txt" onChange={(e) => onPickUploadFile(e.target.files?.[0] || null)} />
          {uploadFile && <div className="text-sm text-slate-600">Selected: {uploadFile.name} ({fmtBytes(uploadFile.size)})</div>}
          {uploadError && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{uploadError}</div>}
          {uploadM.error && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{errMsg(uploadM.error)}</div>}
        </div>
      </Dialog>

      <Dialog open={rejectId !== null} title="Reject material" description="Rejection reason is required by backend." onClose={() => { setRejectId(null); setRejectReason('') }} actions={<><Button variant="secondary" onClick={() => { setRejectId(null); setRejectReason('') }}>Cancel</Button><Button variant="danger" onClick={() => { if (rejectId) void reviewM.mutateAsync({ id: rejectId, approve: false, reason: rejectReason }).then(() => { setRejectId(null); setRejectReason('') }) }} disabled={!rejectReason.trim() || reviewM.isPending}>{reviewM.isPending ? 'Rejecting...' : 'Reject'}</Button></>}>
        <Textarea label="Reason" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
      </Dialog>
    </div>
  )
}
