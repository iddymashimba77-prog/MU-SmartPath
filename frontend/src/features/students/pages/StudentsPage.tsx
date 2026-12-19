import { useMemo, useState } from 'react'
import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { SearchInput } from '@/components/ui/SearchInput'
import { Select } from '@/components/ui/Select'
import { StatusPill } from '@/components/ui/StatusPill'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { toApiError } from '@/lib/api/errors'
import { useUser, useUsers } from '../hooks/useStudents'
import type { UserRecord } from '../types'

function fullName(u: UserRecord) {
  const n = `${u.first_name} ${u.last_name}`.trim()
  return n || u.username
}

export function StudentsPage() {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const users = useUsers({ page })
  const detail = useUser(selectedId)

  const students = useMemo(() => {
    const rows = (users.data?.results ?? []).filter((u) => u.student_profile || u.roles.includes('STUDENT'))
    return rows.filter((u) => {
      const q = search.trim().toLowerCase()
      const matchesSearch = !q || [u.username, u.email, u.first_name, u.last_name, u.student_profile?.registration_number ?? ''].join(' ').toLowerCase().includes(q)
      const matchesStatus = !status || u.student_profile?.status === status
      return matchesSearch && matchesStatus
    })
  }, [users.data?.results, search, status])

  return (
    <PageContainer
      title="Students"
      description="Read-only student profile visibility from verified account records. Registration/verification is not exposed as a backend workflow endpoint."
    >
      <div className="space-y-5">
        <Card className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <SearchInput label="Filter current page" onClear={() => setSearch('')} onChange={(e) => setSearch(e.target.value)} placeholder="Name, username, email, reg no." value={search} />
            <Select label="Profile status" onChange={(e) => setStatus(e.target.value)} value={status}>
              <option value="">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="GRADUATED">Graduated</option>
            </Select>
            <div className="flex items-end">
              <p className="text-xs leading-5 text-ink-muted">Data source: `/api/v1/users/` (admin-only). Filters apply to the currently loaded page.</p>
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold text-ink">Student records</h3>
            <div className="flex items-center gap-2">
              <Button disabled={!users.data?.previous} onClick={() => setPage((p) => Math.max(1, p - 1))} size="sm" variant="secondary">Previous</Button>
              <span className="text-sm text-ink-muted">Page {page}</span>
              <Button disabled={!users.data?.next} onClick={() => setPage((p) => p + 1)} size="sm" variant="secondary">Next</Button>
            </div>
          </div>
          {users.error ? <p className="text-sm text-danger" role="alert">{toApiError(users.error).message}</p> : null}
          {users.isLoading ? <LoadingState label="Loading students..." /> : students.length === 0 ? <EmptyState description="No student profiles found on this page." title="No students found" /> : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
                    <th className="px-3 py-2 font-medium">Name</th>
                    <th className="px-3 py-2 font-medium">Registration no.</th>
                    <th className="px-3 py-2 font-medium">Programme ID</th>
                    <th className="px-3 py-2 font-medium">Class group ID</th>
                    <th className="px-3 py-2 font-medium">Profile status</th>
                    <th className="px-3 py-2 font-medium">Account</th>
                    <th className="px-3 py-2 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((u) => (
                    <tr key={u.id} className="border-b border-line/70">
                      <td className="px-3 py-3 text-ink-soft"><div className="font-medium text-ink">{fullName(u)}</div><div className="text-xs text-ink-muted">{u.email || u.username}</div></td>
                      <td className="px-3 py-3 text-ink-soft">{u.student_profile?.registration_number ?? '—'}</td>
                      <td className="px-3 py-3 text-ink-soft">{u.student_profile?.programme ?? '—'}</td>
                      <td className="px-3 py-3 text-ink-soft">{u.student_profile?.class_group ?? '—'}</td>
                      <td className="px-3 py-3">{u.student_profile ? <StatusPill tone={u.student_profile.status === 'ACTIVE' ? 'success' : u.student_profile.status === 'SUSPENDED' ? 'warning' : 'neutral'}>{u.student_profile.status}</StatusPill> : <span className="text-ink-muted">No profile</span>}</td>
                      <td className="px-3 py-3">{u.is_active ? <StatusPill tone="success">Active</StatusPill> : <StatusPill tone="danger">Inactive</StatusPill>}</td>
                      <td className="px-3 py-3"><Button onClick={() => setSelectedId(u.id)} size="sm" variant="secondary">View</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-xs text-ink-muted">Total users in API response: {users.data?.count ?? 0}. This page shows student-profile records from fetched user pages; no backend student-registration or verification endpoint is exposed.</p>
        </Card>
      </div>

      <Dialog actions={<Button onClick={() => setSelectedId(null)} variant="secondary">Close</Button>} description="Profile details from verified backend account record." onClose={() => setSelectedId(null)} open={selectedId !== null} title="Student profile">
        {detail.isLoading ? <LoadingState label="Loading profile..." /> : detail.error ? <p className="text-sm text-danger" role="alert">{toApiError(detail.error).message}</p> : detail.data ? <StudentDetail user={detail.data} /> : null}
      </Dialog>
    </PageContainer>
  )
}

function StudentDetail({ user }: { user: UserRecord }) {
  const p = user.student_profile
  return (
    <div className="space-y-3 text-sm">
      <Detail label="Name" value={fullName(user)} />
      <Detail label="Username" value={user.username} />
      <Detail label="Email" value={user.email || '—'} />
      <Detail label="Roles" value={user.roles.join(', ') || '—'} />
      <Detail label="Account active" value={user.is_active ? 'Yes' : 'No'} />
      <Detail label="Registration number" value={p?.registration_number ?? '—'} />
      <Detail label="Programme ID" value={p?.programme ?? '—'} />
      <Detail label="Class group ID" value={p?.class_group ?? '—'} />
      <Detail label="Profile status" value={p?.status ?? 'No student profile'} />
      <Detail label="Profile created" value={p?.created_at ? new Date(p.created_at).toLocaleString() : '—'} />
      <Detail label="Profile updated" value={p?.updated_at ? new Date(p.updated_at).toLocaleString() : '—'} />
      <p className="rounded-xl border border-line bg-surface-alt p-3 text-xs leading-5 text-ink-muted">No verified backend endpoint exists for student self-registration, registration verification workflow, or student self-profile editing. Status shown is the stored profile status.</p>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string | number }) {
  return <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2"><span className="text-ink-muted">{label}</span><span className="text-right font-medium text-ink">{value}</span></div>
}
