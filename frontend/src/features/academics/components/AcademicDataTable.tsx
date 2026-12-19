import type { ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/EmptyState'
import { LoadingState } from '@/components/ui/LoadingState'
import { toApiError } from '@/lib/api/errors'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
}

export function AcademicDataTable<T extends { id: number }>({
  title,
  columns,
  rows,
  isLoading,
  error,
  canManage,
  onAdd,
  onEdit,
  addLabel = 'Add',
}: {
  title: string
  columns: Column<T>[]
  rows: T[]
  isLoading: boolean
  error: unknown
  canManage?: boolean
  onAdd?: () => void
  onEdit?: (row: T) => void
  addLabel?: string
}) {
  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-ink">{title}</h3>
        {canManage && onAdd ? <Button onClick={onAdd} size="sm">{addLabel}</Button> : null}
      </div>
      {error ? <p className="text-sm text-danger" role="alert">{toApiError(error).message}</p> : null}
      {isLoading ? <LoadingState label={`Loading ${title.toLowerCase()}...`} /> : rows.length === 0 ? <EmptyState description="No records found for the current filters." title="No records" /> : (
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-muted">
                {columns.map((c) => <th key={c.key} className="px-3 py-2 font-medium">{c.header}</th>)}
                {canManage && onEdit ? <th className="px-3 py-2 font-medium">Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line/70 align-top">
                  {columns.map((c) => <td key={c.key} className="px-3 py-3 text-ink-soft">{c.render(row)}</td>)}
                  {canManage && onEdit ? (
                    <td className="px-3 py-3">
                      <Button onClick={() => onEdit(row)} size="sm" variant="secondary">Edit</Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  )
}
