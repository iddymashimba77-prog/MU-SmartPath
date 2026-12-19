export type TimetableSessionType = 'LECTURE'|'TUTORIAL'|'PRACTICAL'|'SEMINAR'|'OTHER'
export type TimetableStatus = 'DRAFT'|'PUBLISHED'|'CANCELLED'|'RESCHEDULED'

export interface TimetableHistoryEntry {
  id: number; action: string; previous_status: string; new_status: string; snapshot: Record<string, unknown>; note: string;
  actor: number | null; actor_name: string; created_at: string;
}
export interface TimetableEntry {
  id: number; course: number; course_code: string; course_name: string; academic_period: number; class_group: number; class_group_code: string;
  lecturer: number | null; lecturer_name: string; day_of_week: number; start_time: string; end_time: string; venue: string;
  session_type: TimetableSessionType | string; status: TimetableStatus | string; is_published: boolean; source: string; notes: string;
  created_by: number | null; created_at: string; updated_at: string; history?: TimetableHistoryEntry[];
}
export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type ListParams = Record<string, string | number | boolean | undefined>
export interface TimetableImportRow { line: number; valid: boolean; errors: unknown; duplicate: boolean; data: Record<string, string> }
export interface TimetableImportPreview { batch_id: number; summary: { total: number; valid: number; errors: number; duplicates: number }; rows: TimetableImportRow[] }
export interface TimetableImportCommit { batch_id: number; created: number; errors: number; duplicates: number }
