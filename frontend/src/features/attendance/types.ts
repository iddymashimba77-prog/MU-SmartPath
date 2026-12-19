export type AttendanceSessionStatus = 'DRAFT'|'OPEN'|'COMPLETED'|'LOCKED'|'CANCELLED'
export type AttendanceSessionType = 'LECTURE'|'TUTORIAL'|'PRACTICAL'|'SEMINAR'|'OTHER'
export type AttendanceRecordStatus = 'PRESENT'|'ABSENT'|'LATE'|'EXCUSED'
export type AttendanceSource = 'MANUAL'|'GPS_SELF_CHECK_IN'|'ADMIN_CORRECTION'

export interface Classroom {
  id: number; name: string; code: string; campus: number | null;
  latitude: string | null; longitude: string | null;
  geofence_width_m: number; geofence_length_m: number; max_gps_accuracy_m: number;
  geofence_enabled: boolean; is_active: boolean; notes: string;
  created_by: number | null; created_by_username?: string; updated_by: number | null; updated_by_username?: string;
  created_at: string; updated_at: string;
}

export interface AttendanceHistoryEntry {
  id: number; action: string; previous_status: string; new_status: string; reason: string; changed_by: number; changed_by_username: string; changed_at: string; metadata?: Record<string, unknown>;
}
export interface AttendanceRecordItem {
  id: number; attendance_session: number; session_date?: string; course_code?: string; course_name?: string;
  student: number; student_username: string; student_registration_number: string | null;
  status: AttendanceRecordStatus; check_in_time: string | null; remarks: string; marked_by: number; marked_by_username: string; marked_at: string; updated_at: string;
  source?: AttendanceSource | string; check_in_latitude?: string | null; check_in_longitude?: string | null; gps_accuracy_m?: string | null; distance_from_center_m?: string | null; is_within_geofence?: boolean | null;
  history?: AttendanceHistoryEntry[];
}
export interface AttendanceSession {
  id: number; course: number; course_code: string; course_name: string; academic_period: number; class_group: number; class_group_code: string;
  lecturer: number; lecturer_username: string; timetable_entry: number | null; classroom: number | null; classroom_name?: string | null; classroom_code?: string | null;
  session_date: string; start_time: string; end_time: string; check_in_opens_at?: string | null; check_in_closes_at?: string | null; geofence_required?: boolean;
  session_type: AttendanceSessionType | string; topic_or_description: string; status: AttendanceSessionStatus | string; notes: string;
  created_by: number; completed_at: string | null; locked_at: string | null; cancelled_at: string | null; cancelled_reason: string;
  records_count: number; created_at: string; updated_at: string;
  already_checked_in?: boolean; my_record_status?: string | null; my_check_in_time?: string | null;
}
export interface EligibleStudent {
  student_id: number; username: string; registration_number: string | null; full_name: string; attendance_status: AttendanceRecordStatus | null; record_id: number | null; remarks: string; checked_in_at?: string | null; source?: string | null;
}
export interface AttendanceSummary {
  present: number; absent: number; late: number; excused: number; total_eligible_sessions: number; attendance_percentage: number; warning: boolean; warning_threshold_percent: number;
  course: number; course_code: string; course_name: string; academic_period: number | null;
}
export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type ListParams = Record<string, string | number | boolean | undefined>
export interface SessionProgress { session_id:number; total_eligible_students:number; checked_in_count:number; not_checked_in_count:number; present:number; absent:number; late:number; excused:number; status:string }
export interface CheckInAttempt { id:number; attendance_session:number; student:number; student_username:string; attempted_at:string; latitude:string|null; longitude:string|null; gps_accuracy_m:string|null; distance_from_center_m:string|null; is_within_geofence:boolean|null; result:'ACCEPTED'|'REJECTED'; failure_reason:string; failure_detail:string }
export interface CheckInResponse { detail: string; record: AttendanceRecordItem }
export interface StudentReportRow extends AttendanceSummary { student: { id:number; username:string; full_name:string; registration_number:string|null }; }
export interface CourseReport { course: string; class_group: string; academic_period: number; results: Array<{ student_id:number; username:string; registration_number:string|null } & Omit<AttendanceSummary,'course'|'course_code'|'course_name'|'academic_period'>> }
export interface ClassGroupReport { class_group: string; academic_period: number; results: any[]; low_attendance: any[]; warning_threshold_percent: number; warning_note: string }
