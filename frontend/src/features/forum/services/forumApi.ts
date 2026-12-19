import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type {
  ForumAttachment,
  ForumCategory,
  ForumPost,
  ForumPostPayload,
  ForumReactionResult,
  ForumReport,
  ForumReportPayload,
  ForumReviewPayload,
  ForumTopic,
  ForumTopicPayload,
  ListParams,
  Paginated,
} from '../types'

async function list<T>(url: string, params?: ListParams): Promise<Paginated<T>> {
  const { data } = await apiClient.get<Paginated<T>>(url, { params })
  return data
}

async function one<T>(url: string): Promise<T> {
  const { data } = await apiClient.get<T>(url)
  return data
}

async function post<T>(url: string, payload?: unknown): Promise<T> {
  const { data } = await apiClient.post<T>(url, payload)
  return data
}

export const forumApi = {
  listCategories: (params?: ListParams) => list<ForumCategory>(endpoints.forum.categories, params),

  listTopics: (params?: ListParams) => list<ForumTopic>(endpoints.forum.topics, params),
  getTopic: (id: number) => one<ForumTopic>(endpoints.forum.topic(id)),
  createTopic: (payload: ForumTopicPayload) => post<ForumTopic>(endpoints.forum.topics, payload),
  updateTopic: async (id: number, payload: Partial<ForumTopicPayload>) => {
    const { data } = await apiClient.patch<ForumTopic>(endpoints.forum.topic(id), payload)
    return data
  },
  archiveTopic: async (id: number, reason = '') => {
    await apiClient.delete(endpoints.forum.topic(id), { data: { reason } })
  },
  closeTopic: (id: number, reason = '') => post<ForumTopic>(endpoints.forum.topicClose(id), { reason }),
  lockTopic: (id: number, reason = '') => post<ForumTopic>(endpoints.forum.topicLock(id), { reason }),
  pinTopic: (id: number, isPinned = true, reason = '') => post<ForumTopic>(endpoints.forum.topicPin(id), { is_pinned: isPinned, reason }),

  listTopicPosts: async (topicId: number) => one<ForumPost[]>(endpoints.forum.topicPosts(topicId)),
  createPost: (topicId: number, payload: ForumPostPayload) => post<ForumPost>(endpoints.forum.topicPosts(topicId), payload),
  getPost: (id: number) => one<ForumPost>(endpoints.forum.post(id)),
  updatePost: async (id: number, content: string) => {
    const { data } = await apiClient.patch<ForumPost>(endpoints.forum.post(id), { content })
    return data
  },
  hidePost: async (id: number, reason = '') => {
    await apiClient.delete(endpoints.forum.post(id), { data: { reason } })
  },
  reactToPost: (id: number, reactionType: 'LIKE' | 'HELPFUL') => post<ForumReactionResult>(endpoints.forum.postReactions(id), { reaction_type: reactionType }),
  reportPost: (id: number, payload: ForumReportPayload) => post<ForumReport>(endpoints.forum.postReport(id), payload),

  uploadAttachment: async (postId: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    const { data } = await apiClient.post<ForumAttachment>(endpoints.forum.postAttachments(postId), form)
    return data
  },
  downloadAttachment: (id: number) => apiClient.get<Blob>(endpoints.forum.attachmentDownload(id), { responseType: 'blob' }),

  listReports: (params?: ListParams) => list<ForumReport>(endpoints.forum.reports, params),
  reviewReport: (id: number, payload: ForumReviewPayload) => post<ForumReport>(endpoints.forum.reportReview(id), payload),
}
