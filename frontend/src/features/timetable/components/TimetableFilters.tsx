import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { DAY_NAMES } from '../utils'

export interface TimetableFilterValue {
  academic_period?: string; class_group?: string; course?: string; lecturer?: string; status?: string; session_type?: string; is_published?: string; day_of_week?: string; q?: string;
}
export function TimetableFilters({ value, onChange, showAdminFilters=false }: { value: TimetableFilterValue; onChange: (v: TimetableFilterValue) => void; showAdminFilters?: boolean }) {
  const set = (k: keyof TimetableFilterValue, v: string) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-4">
      <Input label="Search (course/venue/lecturer)" value={value.q ?? ''} onChange={(e)=>set('q', e.target.value)} placeholder="Type to filter locally..." />
      <Select label="Day" value={value.day_of_week ?? ''} onChange={(e)=>set('day_of_week', e.target.value)}><option value="">All days</option>{DAY_NAMES.map((d,i)=><option key={d} value={i}>{d}</option>)}</Select>
      <Select label="Status" value={value.status ?? ''} onChange={(e)=>set('status', e.target.value)}><option value="">All statuses</option>{['DRAFT','PUBLISHED','CANCELLED','RESCHEDULED'].map(s=><option key={s} value={s}>{s}</option>)}</Select>
      <Select label="Session type" value={value.session_type ?? ''} onChange={(e)=>set('session_type', e.target.value)}><option value="">All types</option>{['LECTURE','TUTORIAL','PRACTICAL','SEMINAR','OTHER'].map(s=><option key={s} value={s}>{s}</option>)}</Select>
      {showAdminFilters ? <>
        <Input label="Academic period ID" value={value.academic_period ?? ''} onChange={(e)=>set('academic_period', e.target.value)} />
        <Input label="Class group ID" value={value.class_group ?? ''} onChange={(e)=>set('class_group', e.target.value)} />
        <Input label="Course ID" value={value.course ?? ''} onChange={(e)=>set('course', e.target.value)} />
        <Input label="Lecturer ID" value={value.lecturer ?? ''} onChange={(e)=>set('lecturer', e.target.value)} />
        <Select label="Published" value={value.is_published ?? ''} onChange={(e)=>set('is_published', e.target.value)}><option value="">Any</option><option value="true">Published</option><option value="false">Not published</option></Select>
      </> : null}
    </div>
  )
}
