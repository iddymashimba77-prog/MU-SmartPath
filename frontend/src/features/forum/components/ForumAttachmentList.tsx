import { useState } from 'react'
import { Download, Paperclip } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { forumApi } from '../services/forumApi'
import { useUploadForumAttachment } from '../hooks/useForum'
import type { ForumAttachment } from '../types'
import { filenameFromDisposition, forumError, formatForumBytes, validateForumAttachment } from '../utils'

async function readBlobError(error: unknown): Promise<string> {
  const data = (error as { response?: { data?: unknown } })?.response?.data
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text()) as { detail?: string; non_field_errors?: string[] }
      return parsed.detail ?? parsed.non_field_errors?.[0] ?? forumError(error)
    } catch {
      return forumError(error)
    }
  }
  return forumError(error)
}

export function ForumAttachmentList({
  attachments,
  postId,
  canUpload = false,
}: {
  attachments: ForumAttachment[]
  postId: number
  canUpload?: boolean
}) {
  const upload = useUploadForumAttachment()
  const [file, setFile] = useState<File | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  async function onUpload() {
    if (!file) return
    const error = validateForumAttachment(file)
    if (error) {
      setValidationError(error)
      return
    }
    setValidationError(null)
    setActionError(null)
    try {
      await upload.mutateAsync({ postId, file })
      setFile(null)
    } catch (error) {
      setActionError(forumError(error))
    }
  }

  async function onDownload(id: number) {
    setActionError(null)
    setDownloadingId(id)
    try {
      const response = await forumApi.downloadAttachment(id)
      const disposition = String(response.headers?.['content-disposition'] ?? '')
      const filename = filenameFromDisposition(disposition, `forum-attachment-${id}`)
      const url = window.URL.createObjectURL(response.data as Blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.URL.revokeObjectURL(url)
    } catch (error) {
      setActionError(await readBlobError(error))
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <div className="mt-3 rounded-xl border border-line bg-surface-soft p-3">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
        <Paperclip className="size-3.5" aria-hidden="true" />
        Attachments
      </div>
      {attachments.length === 0 ? <p className="mt-2 text-xs text-ink-muted">No attachments on this post.</p> : (
        <div className="mt-2 space-y-2">
          {attachments.map((attachment) => (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface px-3 py-2 text-sm" key={attachment.id}>
              <div className="min-w-0">
                <div className="truncate font-medium text-ink">{attachment.original_filename}</div>
                <div className="text-xs text-ink-muted">{formatForumBytes(attachment.file_size)} · {attachment.file_type}</div>
              </div>
              <Button size="sm" variant="secondary" loading={downloadingId === attachment.id} onClick={() => void onDownload(attachment.id)}>
                <Download className="size-3.5" aria-hidden="true" /> Download
              </Button>
            </div>
          ))}
        </div>
      )}
      {canUpload ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <div className="min-w-56 flex-1">
            <label className="mb-1 block text-xs font-medium text-ink-soft" htmlFor={`forum-upload-${postId}`}>Add attachment</label>
            <input
              accept=".pdf,.txt,.doc,.docx,.ppt,.pptx,.png,.jpg,.jpeg"
              className="block w-full text-xs text-ink-muted file:mr-3 file:rounded-lg file:border-0 file:bg-accent-soft file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-accent-dark"
              id={`forum-upload-${postId}`}
              onChange={(event) => {
                setValidationError(null)
                setActionError(null)
                setFile(event.target.files?.[0] ?? null)
              }}
              type="file"
            />
          </div>
          <Button size="sm" loading={upload.isPending} disabled={!file} onClick={() => void onUpload()}>Upload</Button>
        </div>
      ) : null}
      {file ? <p className="mt-2 text-xs text-ink-muted">Selected: {file.name} ({formatForumBytes(file.size)})</p> : null}
      {validationError ? <p className="mt-2 text-xs text-danger" role="alert">{validationError}</p> : null}
      {actionError ? <p className="mt-2 text-xs text-danger" role="alert">{actionError}</p> : null}
    </div>
  )
}
