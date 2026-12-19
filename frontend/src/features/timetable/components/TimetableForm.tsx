import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Textarea } from '@/components/ui/Textarea'
import { timetableFormSchema, type TimetableFormValues } from '../schemas'
import type { TimetableEntry } from '../types'
import { DAY_NAMES } from '../utils'

export function TimetableForm({ initial, submitting, onSubmit, onCancel, canChooseLecturer }: { initial?: Partial<TimetableEntry>; submitting?: boolean; onSubmit: (values: TimetableFormValues) => void; onCancel: () => void; canChooseLecturer: boolean }) {
  const form = useForm<TimetableFormValues>({
    resolver: zodResolver(timetableFormSchema),
    defaultValues: {
      course: initial?.course as any,
      academic_period: initial?.academic_period as any,
      class_group: initial?.class_group as any,
      lecturer: initial?.lecturer as any,
      day_of_week: initial?.day_of_week ?? 0,
      start_time: initial?.start_time?.slice(0,5) ?? '',
      end_time: initial?.end_time?.slice(0,5) ?? '',
      venue: initial?.venue ?? '',
      session_type: (initial?.session_type as any) ?? 'LECTURE',
      status: (initial?.status as any) ?? 'DRAFT',
      notes: initial?.notes ?? '',
    },
  })
  useEffect(() => { form.reset({ course: initial?.course as any, academic_period: initial?.academic_period as any, class_group: initial?.class_group as any, lecturer: initial?.lecturer as any, day_of_week: initial?.day_of_week ?? 0, start_time: initial?.start_time?.slice(0,5) ?? '', end_time: initial?.end_time?.slice(0,5) ?? '', venue: initial?.venue ?? '', session_type: (initial?.session_type as any) ?? 'LECTURE', status: (initial?.status as any) ?? 'DRAFT', notes: initial?.notes ?? '' }) }, [initial, form])
  const e = form.formState.errors
  return (
    <form className="space-y-4" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="grid gap-3 md:grid-cols-2">
        <Input label="Course ID" type="number" {...form.register('course')} error={e.course?.message} helperText="Use verified course ID." />
        <Input label="Academic period ID" type="number" {...form.register('academic_period')} error={e.academic_period?.message} />
        <Input label="Class group ID" type="number" {...form.register('class_group')} error={e.class_group?.message} />
        <Input label="Lecturer user ID" type="number" {...form.register('lecturer')} error={e.lecturer?.message} disabled={!canChooseLecturer} helperText={canChooseLecturer ? 'Lecturer/staff user ID.' : 'Lecturers can only manage their own entries.'} />
        <Select label="Day of week" {...form.register('day_of_week')} error={e.day_of_week?.message}>{DAY_NAMES.map((d,i)=><option key={d} value={i}>{d}</option>)}</Select>
        <Select label="Session type" {...form.register('session_type')} error={e.session_type?.message}>{['LECTURE','TUTORIAL','PRACTICAL','SEMINAR','OTHER'].map(s=><option key={s} value={s}>{s}</option>)}</Select>
        <Input label="Start time" type="time" {...form.register('start_time')} error={e.start_time?.message} />
        <Input label="End time" type="time" {...form.register('end_time')} error={e.end_time?.message} />
        <Input label="Venue" {...form.register('venue')} error={e.venue?.message} />
        <Select label="Status" {...form.register('status')} error={e.status?.message}>{['DRAFT','PUBLISHED','CANCELLED','RESCHEDULED'].map(s=><option key={s} value={s}>{s}</option>)}</Select>
      </div>
      <Textarea label="Notes" rows={3} {...form.register('notes')} error={e.notes?.message} />
      <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="submit" disabled={submitting}>{submitting ? 'Saving...' : 'Save timetable entry'}</Button></div>
    </form>
  )
}
