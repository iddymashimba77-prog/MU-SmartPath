export type ForumTopicType = 'QUESTION' | 'DISCUSSION' | 'ANNOUNCEMENT'
export type ForumTopicStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED'
export type ForumPostStatus = 'VISIBLE' | 'HIDDEN' | 'REMOVED'
export type ForumReactionType = 'LIKE' | 'HELPFUL'
export type ForumReportStatus = 'PENDING' | 'REVIEWED' | 'DISMISSED' | 'ACTION_TAKEN'
export type ForumReportAction = 'DISMISS' | 'HIDE' | 'REMOVE' | 'RESTORE'

export type ListParams = Record<string, string | number | boolean | undefined>

export interface Paginated<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export interface ForumCategory {
  id: number
  name: string
  description: string
  is_active: boolean
}

export interface AuthorizedCourse {
  id: number
  code: string
  name: string
}

export interface ForumAttachment {
  id: number
  post: number
  original_filename: string
  file_type: string
  file_size: number
  uploaded_by: number
  uploaded_at: string
  download_url?: string
}

export interface ForumPost {
  id: number
  topic: number
  parent_post: number | null
  author: number
  author_username: string
  content: string
  status: ForumPostStatus | string
  is_answer: boolean
  created_at: string
  updated_at: string
  edited_at: string | null
  attachments: ForumAttachment[]
  reaction_counts: Record<string, number>
  replies: ForumPost[]
}

export interface ForumTopic {
  id: number
  title: string
  description: string
  category: number
  category_name: string
  course: number | null
  course_code: string
  academic_period: number | null
  created_by: number
  created_by_username: string
  topic_type: ForumTopicType | string
  status: ForumTopicStatus | string
  is_pinned: boolean
  is_locked: boolean
  is_university_wide: boolean
  posts_count: number
  created_at: string
  updated_at: string
}

export interface ForumReport {
  id: number
  post: number
  reported_by: number
  reported_by_username: string
  reason: string
  description: string
  status: ForumReportStatus | string
  reviewed_by: number | null
  reviewed_at: string | null
  resolution_notes: string
  created_at: string
}

export interface ForumTopicPayload {
  title: string
  description?: string
  category: number
  course?: number | null
  academic_period?: number | null
  topic_type?: ForumTopicType
  status?: ForumTopicStatus
  is_university_wide?: boolean
}

export interface ForumPostPayload {
  content: string
  parent_post?: number
}

export interface ForumReportPayload {
  reason: string
  description?: string
}

export interface ForumReviewPayload {
  action: ForumReportAction
  resolution_notes?: string
}

export interface ForumReactionResult {
  status: 'added' | 'removed'
}
