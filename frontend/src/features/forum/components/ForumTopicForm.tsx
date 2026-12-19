import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { fieldErrorsFromZod, topicFormSchema, topicStatusValues, topicTypeValues } from '../schemas/forumSchemas'
import type { AuthorizedCourse, ForumCategory, ForumTopic, ForumTopicPayload, ForumTopicStatus, ForumTopicType } from '../types'
import type { ForumRoleFlags } from '../utils'

interface Props {
  categories: ForumCategory[]
  courses: AuthorizedCourse[]
  periods: { id: number; name: string }[]
  initial?: ForumTopic | null
  flags: ForumRoleFlags
  canUniversityWide: boolean
  backendErrors?: Record<string, string[]>
  pending?: boolean
  onSubmit: (payload: ForumTopicPayload) => Promise<void>
  onCancel: () => void
}

export function ForumTopicForm({
  categories,
  courses,
  periods,
  initial,
  flags,
  canUniversityWide,
  backendErrors = {},
  pending = false,
  onSubmit,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [category, setCategory] = useState(initial ? String(initial.category) : '')
  const [course, setCourse] = useState(initial?.course ? String(initial.course) : '')
  const [academicPeriod, setAcademicPeriod] = useState(initial?.academic_period ? String(initial.academic_period) : '')
  const [topicType, setTopicType] = useState<string>(String(initial?.topic_type ?? 'DISCUSSION'))
  const [status, setStatus] = useState<string>(String(initial?.status ?? 'PUBLISHED'))
  const [universityWide, setUniversityWide] = useState(Boolean(initial?.is_university_wide))
  const [errors, setErrors] = useState<Record<string, string[]>>({})

  const error = (key: string) => errors[key]?.[0] ?? backendErrors[key]?.[0]

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const payload = {
      title: title.trim(),
      description: description.trim(),
      category: Number(category),
      course: universityWide || !course ? null : Number(course),
      academic_period: academicPeriod ? Number(academicPeriod) : null,
      topic_type: topicType as ForumTopicType,
      status: status as ForumTopicStatus,
      is_university_wide: universityWide,
    }
    const parsed = topicFormSchema.safeParse(payload)
    if (!parsed.success) {
      setErrors(fieldErrorsFromZod(parsed.error))
      return
    }
    setErrors({})
    await onSubmit(parsed.data)
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Input label="Title" value={title} onChange={(event) => setTitle(event.target.value)} error={error('title')} required />
      <Textarea label="Description" value={description} onChange={(event) => setDescription(event.target.value)} error={error('description')} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          label="Category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          error={error('category')}
          options={[{ value: '', label: 'Select category' }, ...categories.map((item) => ({ value: String(item.id), label: item.name }))]}
        />
        <Select
          label="Topic type"
          value={topicType}
          onChange={(event) => setTopicType(event.target.value)}
          options={topicTypeValues
            .filter((value) => value !== 'ANNOUNCEMENT' || flags.admin || flags.officer || flags.lecturer)
            .map((value) => ({ value, label: value.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) }))}
        />
        <Select
          label="Course"
          value={course}
          onChange={(event) => setCourse(event.target.value)}
          disabled={universityWide}
          error={error('course')}
          options={[{ value: '', label: 'Select course' }, ...courses.map((item) => ({ value: String(item.id), label: `${item.code} - ${item.name}` }))]}
        />
        <Select
          label="Academic period (optional)"
          value={academicPeriod}
          onChange={(event) => setAcademicPeriod(event.target.value)}
          options={[{ value: '', label: 'None' }, ...periods.map((item) => ({ value: String(item.id), label: item.name }))]}
        />
        <Select
          label="Status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          options={topicStatusValues.map((value) => ({ value, label: value.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) }))}
        />
      </div>
      {canUniversityWide ? (
        <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-soft p-3 text-sm text-ink">
          <input
            checked={universityWide}
            className="mt-1 size-4"
            onChange={(event) => {
              setUniversityWide(event.target.checked)
              if (event.target.checked) setCourse('')
            }}
            type="checkbox"
          />
          <span>
            University-wide discussion
            <span className="mt-1 block text-xs text-ink-muted">Backend allows this only for admins/officers and forbids a course link.</span>
          </span>
        </label>
      ) : null}
      {error('is_university_wide') ? <p className="text-xs text-danger" role="alert">{error('is_university_wide')}</p> : null}
      {error('form') ? <p className="text-sm text-danger" role="alert">{error('form')}</p> : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={pending} disabled={pending}>{initial ? 'Save changes' : 'Create discussion'}</Button>
      </div>
    </form>
  )
}
