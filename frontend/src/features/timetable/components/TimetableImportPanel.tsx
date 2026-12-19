import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useImportCommit, useImportPreview } from '../hooks/useTimetable'
import { toApiError } from '@/lib/api/errors'

export function TimetableImportPanel() {
  const [file, setFile] = useState<File | null>(null)
  const preview = useImportPreview()
  const commit = useImportCommit()
  const err = preview.error || commit.error
  return (
    <Card className="space-y-4">
      <div>
        <h3 className="text-base font-semibold text-ink">CSV import (admin/officer)</h3>
        <p className="text-xs text-ink-muted">Backend-supported preview/commit import. Required CSV headers: course_code, academic_period_id, class_group_code, lecturer_username, day_of_week, start_time, end_time, venue, session_type.</p>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm"><span className="mb-2 block font-medium text-ink-soft">CSV file</span><input type="file" accept=".csv,text/csv" onChange={(e)=>setFile(e.target.files?.[0] ?? null)} className="block text-sm text-ink-muted" /></label>
        <Button size="sm" variant="secondary" disabled={!file || preview.isPending} onClick={()=>file && preview.mutate(file)}>{preview.isPending?'Previewing...':'Preview'}</Button>
        <Button size="sm" disabled={!file || commit.isPending} onClick={()=>file && commit.mutate(file)}>{commit.isPending?'Importing...':'Commit import'}</Button>
      </div>
      {err ? <p className="text-sm text-danger" role="alert">{toApiError(err).message}</p> : null}
      {preview.data ? <div className="rounded-md border border-line bg-surface-muted/40 p-3 text-sm"><p className="font-medium text-ink">Preview batch #{preview.data.batch_id}</p><p className="text-ink-muted">Total: {preview.data.summary.total} · Valid: {preview.data.summary.valid} · Errors: {preview.data.summary.errors} · Duplicates: {preview.data.summary.duplicates}</p><div className="mt-2 max-h-48 overflow-auto text-xs">{preview.data.rows.slice(0,20).map((r)=>(<div key={r.line} className={r.valid ? 'text-ink-muted' : 'text-danger'}>Line {r.line}: {r.valid ? (r.duplicate ? 'valid (duplicate)' : 'valid') : JSON.stringify(r.errors)}</div>))}{preview.data.rows.length>20 ? <div className="text-ink-muted">...showing first 20 rows</div> : null}</div></div> : null}
      {commit.data ? <p className="text-sm text-success">Committed batch #{commit.data.batch_id}. Created: {commit.data.created}, Errors: {commit.data.errors}, Duplicates: {commit.data.duplicates}.</p> : null}
    </Card>
  )
}
