import { PageContainer } from '@/components/ui/PageContainer'
import { Card } from '@/components/ui/Card'
import { StatusPill } from '@/components/ui/StatusPill'
import { useAuth } from '@/hooks/useAuth'
import { StatusBadge } from '@/components/ui/StatusBadge'

export function MyProfilePage() {
  const { user } = useAuth()
  const p = user?.student_profile
  const staff = user?.staff_profile

  return (
    <PageContainer
      title="My profile"
      description="Your account and profile details from the verified /auth/me endpoint."
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="space-y-3">
          <h3 className="text-base font-semibold text-ink">Account</h3>
          <Row label="Name" value={`${user?.first_name ?? ''} ${user?.last_name ?? ''}`.trim() || user?.username || '—'} />
          <Row label="Username" value={user?.username ?? '—'} />
          <Row label="Email" value={user?.email || '—'} />
          <Row label="Active" value={user?.is_active ? 'Yes' : 'No'} />
          <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2 text-sm"><span className="text-ink-muted">Roles</span><div className="flex flex-wrap justify-end gap-2">{user?.roles?.map((r) => <StatusBadge key={r} size="sm" tone="info">{r}</StatusBadge>)}</div></div>
        </Card>

        <Card className="space-y-3">
          <h3 className="text-base font-semibold text-ink">Student profile</h3>
          {p ? (
            <>
              <Row label="Registration number" value={p.registration_number} />
              <Row label="Programme ID" value={p.programme ?? '—'} />
              <Row label="Class group ID" value={p.class_group ?? '—'} />
              <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2 text-sm"><span className="text-ink-muted">Status</span><StatusPill tone={p.status === 'ACTIVE' ? 'success' : p.status === 'SUSPENDED' ? 'warning' : 'neutral'}>{p.status}</StatusPill></div>
            </>
          ) : <p className="text-sm text-ink-muted">No student profile is attached to this account.</p>}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-base font-semibold text-ink">Staff profile</h3>
          {staff ? (
            <>
              <Row label="Staff number" value={staff.staff_number} />
              <Row label="Department ID" value={staff.department ?? '—'} />
              <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2 text-sm"><span className="text-ink-muted">Status</span><StatusPill tone={staff.status === 'ACTIVE' ? 'success' : 'neutral'}>{staff.status}</StatusPill></div>
            </>
          ) : <p className="text-sm text-ink-muted">No staff profile is attached to this account.</p>}
        </Card>

        <Card className="space-y-3">
          <h3 className="text-base font-semibold text-ink">Backend limitations</h3>
          <p className="text-sm leading-6 text-ink-muted">Profile data is read-only in this frontend because no verified self-service profile update endpoint was found. Student registration and registration-verification workflows are also not exposed as backend endpoints, so they are not simulated.</p>
        </Card>
      </div>
    </PageContainer>
  )
}

function Row({ label, value }: { label: string; value: string | number }) {
  return <div className="flex items-start justify-between gap-4 border-b border-line/70 pb-2 text-sm"><span className="text-ink-muted">{label}</span><span className="text-right font-medium text-ink">{value}</span></div>
}
