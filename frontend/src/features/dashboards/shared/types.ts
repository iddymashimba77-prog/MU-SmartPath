export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface CourseSummary {
  id: number
  name: string
  code: string
}

export interface ClassGroupSummary {
  id: number
  name: string
  group_code?: string
  programme?: number
  academic_period?: number
  year_of_study?: number
}

export interface AcademicPeriodSummary {
  id: number
  name: string
  academic_year: string
  is_current?: boolean
}

export interface ProgrammeSummary {
  id: number
  name: string
  code: string
}

export interface StudentProfileSummary {
  id: number
  registration_number: string
  programme: number | null
  class_group: number | null
  status: string
  created_at: string
  updated_at: string
}

export interface StaffProfileSummary {
  id: number
  staff_number: string
  department: number | null
  status: string
  created_at: string
  updated_at: string
}

export interface EnrolmentRecord {
  id: number
  student: number
  course: number
  academic_period: number
  class_group: number | null
  enrolled_at: string
  is_active: boolean
}

export interface LecturerAssignmentRecord {
  id: number
  lecturer: number
  course: number
  academic_period: number
  class_group: number | null
  assigned_at: string
  is_active: boolean
}

export interface ClassRepresentativeAssignment {
  id: number
  user: number
  class_group: number
  academic_period: number
  start_date: string
  end_date: string | null
  is_active: boolean
  assigned_at: string
}

export interface TimetableEntry {
  id: number
  course: number
  course_code: string
  course_name: string
  academic_period: number
  class_group: number
  class_group_code: string
  lecturer: number | null
  lecturer_name: string
  day_of_week: number
  start_time: string
  end_time: string
  venue: string
  session_type: string
  status: string
  is_published: boolean
  notes?: string
  created_at: string
  updated_at: string
}

export interface RequestAttachment {
  id: number
  request: number
  uploaded_by: number
  file: string
  original_filename: string
  uploaded_at: string
}

export interface RequestHistoryEntry {
  id: number
  actor: number | null
  actor_name: string
  previous_status: string | null
  new_status: string
  action: string
  note: string
  created_at: string
}

export interface RequestResponseEntry {
  id: number
  request: number
  responder: number
  responder_name: string
  response_text: string
  is_visible_to_student: boolean
  returned_to_student_by: number | null
  created_at: string
  returned_at: string | null
}

export interface ServiceRequest {
  id: number
  student: number
  submitted_through_cr: number | null
  responsible_officer: number | null
  category: number
  class_group: number | null
  academic_period: number | null
  subject: string
  description: string
  original_subject: string
  original_description: string
  priority: string
  status: string
  submitted_at: string
  updated_at: string
  resolved_at: string | null
  attachments: RequestAttachment[]
  history: RequestHistoryEntry[]
  responses: RequestResponseEntry[]
}

export interface RequestCategory {
  id: number
  name: string
  description: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface AppointmentRecord {
  id: number
  student: number
  student_name: string
  staff: number
  staff_name: string
  routed_through_cr: number | null
  class_group: number | null
  academic_period: number | null
  slot: number | null
  booking_mode: string
  appointment_date: string | null
  start_time: string | null
  end_time: string | null
  purpose: string
  location: string
  meeting_method: string
  status: string
  requested_at: string
  confirmed_at: string | null
  cancelled_at: string | null
  completed_at: string | null
  updated_at: string
}

export interface NotificationRecord {
  id: number
  title: string
  message: string
  notification_type: string
  category: string
  related_object_type: string | null
  related_object_id: number | null
  is_read: boolean
  read_at: string | null
  delivery_channel: string
  delivery_status: string
  retry_count: number
  metadata: Record<string, unknown>
  created_at: string
}

export interface AnnouncementRecord {
  id: number
  title: string
  content: string
  category: number | null
  category_name: string
  priority: string
  target_audience: string
  target_class_group: number | null
  publication_status: string
  publish_at: string | null
  expiry_at: string | null
  is_pinned: boolean
  created_by: number | null
  created_by_username: string
  published_at: string | null
  created_at: string
  updated_at: string
  is_read: boolean
}

export interface UniversityEvent {
  id: number
  title: string
  description: string
  category: number | null
  category_name: string
  organizer: number
  organizer_username: string
  venue: string
  start_datetime: string
  end_datetime: string | null
  registration_deadline: string | null
  capacity: number | null
  registration_required: boolean
  publication_status: string
  visibility: string
  registration_count: number
  is_registered: boolean
}

export interface EventRegistrationRecord {
  id: number
  event: number
  user: number
  user_username: string
  registration_status: string
  registered_at: string
  cancelled_at: string | null
}

export interface LibraryAttachment {
  id: number
  material: number
  file_name: string
  file_format: string
  mime_type: string
  file_size: number
  version: number
  is_active: boolean
  uploaded_at: string
  download_url: string
}

export interface LibraryMaterial {
  id: number
  title: string
  description: string
  category: number
  category_name: string
  academic_year: string
  academic_period: number | null
  academic_period_name: string
  courses: number[]
  course_details: CourseSummary[]
  uploaded_by: number
  uploaded_by_username: string
  approved_by: number | null
  approved_by_username: string | null
  status: string
  review_reason: string
  published_at: string | null
  version: number
  replaces_material: number | null
  is_latest: boolean
  attachments: LibraryAttachment[]
  created_at: string
  updated_at: string
}

export interface StudyPlanRecord {
  id: number
  title: string
  description: string
  course: number | null
  academic_period: number | null
  start_date: string
  end_date: string
  status: string
  progress: {
    total: number
    completed: number
    percent: number
  }
}

export interface StudyPlannerDashboardData {
  reminders_sent: number
  plans_total: number
  tasks_total: number
  tasks_completed: number
  tasks_pending: number
  tasks_in_progress: number
  tasks_missed: number
  due_today: number
}

export interface AttendanceRecord {
  id: number
  attendance_session: number
  student: number
  student_username: string
  student_registration_number: string
  status: string
  check_in_time: string | null
  remarks: string
  marked_at: string
  updated_at: string
}

export interface AttendanceSession {
  id: number
  course: number
  course_code: string
  course_name: string
  academic_period: number
  class_group: number | null
  class_group_code: string
  lecturer: number | null
  lecturer_username: string
  session_date: string
  start_time: string
  end_time: string
  session_type: string
  topic_or_description: string
  status: string
  records_count: number
}

export interface AttendanceSummary {
  course: number
  course_code: string
  course_name: string
  academic_period: number | null
  total_eligible_sessions: number
  present: number
  absent: number
  late: number
  excused: number
  attendance_percentage: number
  warning: boolean
  warning_threshold_percent: number
}

export interface OfficeHourScheduleRecord {
  id: number
  lecturer: number
  lecturer_username: string
  course: number
  course_code: string
  course_name: string
  academic_period: number
  start_datetime: string
  end_datetime: string
  consultation_duration?: number
  session_mode?: string
  maximum_participants?: number
  location: string
  meeting_platform?: string
  status: string
  available_slots_count: number
}

export interface OfficeHourBookingRecord {
  id: number
  office_hour_schedule: number
  course_code: string
  student: number
  student_username: string
  lecturer_username: string
  slot: number | null
  slot_detail: { id: number; date: string; start_time: string; end_time: string } | null
  appointment: number | null
  status: string
  student_question: string
  lecturer_notes: string | null
  created_at: string
  updated_at: string
}

export interface AdminUserSummary {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  is_active: boolean
  is_superuser: boolean
  date_joined: string
  last_login: string | null
  roles: string[]
}

export interface AdminActionRecord {
  id: number
  actor: number | null
  actor_username: string
  target_user: number | null
  target_username: string | null
  action_type: string
  summary: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface AdminActivityData {
  recent_admin_actions: AdminActionRecord[]
  pending_items: {
    pending_requests: number
    pending_library_approvals: number
    pending_regulation_reviews: number
    failed_notifications: number
  }
  recent_notifications: {
    id: number
    category: string
    delivery_channel: string
    delivery_status: string
    created_at: string
  }[]
}

export interface HealthDetailsData {
  status: string
  application: { debug: boolean; timezone: string }
  database: { ok: boolean; vendor: string }
  migrations: { ok: boolean; pending: number | null }
  media: { media_root_exists: boolean }
  notifications: {
    email_backend_configured: boolean
    web_push_configured: boolean
    sms_configured: boolean
  }
}

export interface UsersAnalytics {
  total_users: number
  active_users: number
  inactive_users: number
  by_role: Record<string, number>
  students_by_faculty: { faculty_id: number; faculty: string; total: number }[]
  students_by_department: { department_id: number; department: string; total: number }[]
  students_by_programme: { programme_id: number; programme: string; code: string; total: number }[]
  students_by_class_group: { class_group_id: number; class_group: string; total: number }[]
  new_registrations: { total: number; trend: { date: string; total: number }[] }
}

export interface AcademicsAnalytics {
  totals: {
    courses: number
    programmes: number
    departments: number
    faculties: number
    class_groups: number
    academic_periods: number
    active_student_enrolments: number
    active_lecturer_assignments: number
  }
  enrolments_by_course: { course_id: number; course__code: string; course__name: string; total: number }[]
  class_group_summaries: {
    id: number
    name: string
    programme__name: string
    academic_period__name: string
    student_count: number
  }[]
  academic_period_summaries: {
    id: number
    name: string
    academic_year: string
    is_current: boolean
    enrolments: number
  }[]
  lecturer_assignments_by_course: {
    course_id: number
    course__code: string
    course__name: string
    total: number
  }[]
}

export interface AttendanceAnalytics {
  overall: {
    present: number
    absent: number
    late: number
    excused: number
    eligible: number
    attendance_percentage: number
    warning_threshold_percent: number
  }
  by_course: {
    course_id: number
    course_code: string
    course_name: string
    present: number
    absent: number
    late: number
    excused: number
    eligible: number
    attendance_percentage: number
  }[]
  by_class_group: {
    class_group_id: number
    class_group: string
    present: number
    absent: number
    late: number
    excused: number
    eligible: number
    attendance_percentage: number
  }[]
  low_attendance_students: {
    student_id: number
    username: string
    registration_number: string | null
    course_id: number
    course_code: string
    attendance_percentage: number
    eligible: number
  }[]
  trend: {
    date: string
    present: number
    absent: number
    late: number
    excused: number
    eligible: number
    attendance_percentage: number
  }[]
}

export interface AppointmentsAnalytics {
  totals: {
    total: number
    requested: number
    confirmed: number
    completed: number
    cancelled: number
    pending: number
  }
  by_status: Record<string, number>
  by_staff: { staff_id: number; staff: string; total: number; completed: number; cancelled: number }[]
  queue: {
    total: number
    by_status: Record<string, number>
    average_wait_minutes: number | null
    average_wait_note: string | null
  }
}

export interface TimetableAnalytics {
  totals: { total: number; published: number; cancelled: number; draft: number }
  by_status: Record<string, number>
  by_course: { course_id: number; course__code: string; total: number }[]
  by_lecturer: { lecturer_id: number; lecturer__username: string; total: number }[]
  by_class_group: { class_group_id: number; class_group__name: string; total: number }[]
  import_batches: { status: string; total: number }[]
  conflicts_note: string
}

export interface LibraryAnalytics {
  totals: { total: number; published: number; pending_approval: number; archived: number }
  by_status: Record<string, number>
  by_category: { category_id: number; category: string; total: number }[]
  by_course: { course_id: number; course_code: string; total: number }[]
  access: {
    total_events: number
    by_action: { action: string; total: number }[]
  }
}

export interface CommunicationsAnalytics {
  requests: { total: number; by_status: Record<string, number> }
  notifications: {
    total: number
    by_delivery_status: Record<string, number>
    by_category: { category: string; total: number }[]
    failed_delivery_log_count: number
  }
  forum?: { topics: number; posts: number; reported_pending: number }
  office_hours?: { total_bookings: number; by_status: { status: string; total: number }[] }
  announcements?: { total: number; by_status: { publication_status: string; total: number }[] }
}

export interface EventsAnalytics {
  available: boolean
  detail?: string
  totals?: { total: number; published: number; cancelled: number }
  by_status?: Record<string, number>
  registrations?: { total?: number; active?: number; note?: string }
  top_events?: {
    id: number
    title: string
    publication_status: string
    start_datetime: string
    active_regs: number
  }[]
}

export interface StudyPlannerAnalytics {
  available: boolean
  detail?: string
  totals?: { study_plans: number; tasks: number; completed: number; overdue: number }
  tasks_by_status?: Record<string, number>
  completion_note?: string
}

export interface AnalyticsOverview {
  users: UsersAnalytics
  academics: AcademicsAnalytics
  attendance: AttendanceAnalytics
  appointments: AppointmentsAnalytics
  timetable: TimetableAnalytics
  library: LibraryAnalytics
  communications: CommunicationsAnalytics
  events: EventsAnalytics
  study_planner: StudyPlannerAnalytics
  generated_at: string
}

export type DashboardQueryData =
  | ServiceRequest[]
  | AppointmentRecord[]
  | NotificationRecord[]
  | TimetableEntry[]
  | EnrolmentRecord[]
  | LecturerAssignmentRecord[]
  | LibraryMaterial[]
  | UniversityEvent[]
  | EventRegistrationRecord[]
  | AnnouncementRecord[]
  | StudyPlanRecord[]
  | AttendanceRecord[]
  | OfficeHourBookingRecord[]
  | OfficeHourScheduleRecord[]
  | ClassRepresentativeAssignment[]
  | RequestCategory[]
  | AdminUserSummary[]
  | AnalyticsOverview
  | UsersAnalytics
  | AcademicsAnalytics
  | AttendanceAnalytics
  | AppointmentsAnalytics
  | CommunicationsAnalytics
  | EventsAnalytics
  | AdminActivityData
  | HealthDetailsData
  | StudyPlannerDashboardData
  | AttendanceSummary
  | Record<string, unknown>
