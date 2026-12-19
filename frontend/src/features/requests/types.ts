export type RequestStatus =
  | 'SUBMITTED_TO_CR' | 'CR_REVIEW' | 'FORWARDED_TO_OFFICER' | 'IN_PROGRESS'
  | 'RESPONDED' | 'RETURNED_TO_STUDENT' | 'RESOLVED' | 'REJECTED'
  | 'SUBMITTED' | 'UNDER_REVIEW' | 'FORWARDED'
export type RequestPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'

export interface RequestCategory { id: number; name: string; description: string; is_active: boolean; created_at: string; updated_at: string }
export interface RequestAttachment { id: number; request: number; uploaded_by: number; file: string; original_filename: string; uploaded_at: string }
export interface RequestHistoryItem { id: number; actor: number; actor_name: string; previous_status: string; new_status: string; action: string; note: string; created_at: string }
export interface RequestResponse { id: number; request: number; responder: number; responder_name: string; response_text: string; is_visible_to_student: boolean; returned_to_student_by: number | null; created_at: string; returned_at: string | null }
export interface ServiceRequest {
  id: number; student: number; submitted_through_cr: number | null; responsible_officer: number | null;
  category: number; class_group: number; academic_period: number; subject: string; description: string;
  original_subject: string; original_description: string; priority: RequestPriority; status: RequestStatus;
  submitted_at: string; updated_at: string; resolved_at: string | null;
  attachments: RequestAttachment[]; history: RequestHistoryItem[]; responses: RequestResponse[];
}
export interface PaginatedResponse<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type ListParams = Record<string, string | number | boolean | undefined>
