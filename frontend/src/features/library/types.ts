export type LibraryMaterialStatus = 'DRAFT'|'PENDING_APPROVAL'|'APPROVED'|'REJECTED'|'PUBLISHED'|'UNPUBLISHED'|'ARCHIVED'

export interface LibraryCategory { id: number; name: string; description: string; is_active: boolean }
export interface LibraryCourse { id: number; code: string; name: string }
export interface LibraryAttachment {
  id: number; material: number; file_name: string; file_format: string; mime_type: string; file_size: number;
  version: number; is_active: boolean; uploaded_at: string; download_url: string;
}
export interface LibraryApprovalHistory {
  id: number; action: string; from_status: string; to_status: string; reason: string; actor: number; actor_username: string; created_at: string;
}
export interface LibraryMaterial {
  id: number; title: string; description: string; category: number; category_name: string;
  academic_period: number | null; academic_year: string;
  uploaded_by: number; uploaded_by_username: string;
  status: LibraryMaterialStatus | string; is_published: boolean; copyright_info: string; visibility_notes: string;
  submitted_at: string | null; approved_at: string | null; approved_by: number | null; rejected_at: string | null; rejection_reason: string; published_at: string | null;
  course_ids: number[]; courses_detail: LibraryCourse[];
  attachments: LibraryAttachment[]; approval_history?: LibraryApprovalHistory[];
  created_at: string; updated_at: string;
}
export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type ListParams = Record<string, string | number | boolean | undefined>
