import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { libraryApi } from '@/features/library/services/libraryApi'
import { forumApi } from '../services/forumApi'
import type {
  ForumPostPayload,
  ForumReportPayload,
  ForumReviewPayload,
  ForumTopicPayload,
  ListParams,
} from '../types'

export const forumKeys = {
  all: ['forum'] as const,
  categories: () => ['forum', 'categories'] as const,
  authorizedCourses: () => ['forum', 'authorized-courses'] as const,
  topics: (params?: ListParams) => ['forum', 'topics', params] as const,
  topic: (id: number) => ['forum', 'topic', id] as const,
  topicPosts: (id: number) => ['forum', 'topic', id, 'posts'] as const,
  post: (id: number) => ['forum', 'post', id] as const,
  reports: (params?: ListParams) => ['forum', 'reports', params] as const,
}

function useInvalidateForum() {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: forumKeys.all })
    void queryClient.invalidateQueries({ queryKey: ['dashboards'] })
    void queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }
}

export function useForumCategories(enabled = true) {
  return useQuery({ queryKey: forumKeys.categories(), queryFn: () => forumApi.listCategories(), enabled })
}

export function useForumAuthorizedCourses(enabled = true) {
  return useQuery({ queryKey: forumKeys.authorizedCourses(), queryFn: () => libraryApi.myCourses(), enabled })
}

export function useForumTopics(params?: ListParams, enabled = true) {
  return useQuery({ queryKey: forumKeys.topics(params), queryFn: () => forumApi.listTopics(params), enabled })
}

export function useForumTopic(id: number | null) {
  return useQuery({ queryKey: forumKeys.topic(id ?? 0), queryFn: () => forumApi.getTopic(id as number), enabled: typeof id === 'number' })
}

export function useTopicPosts(topicId: number | null, enabled = true) {
  return useQuery({ queryKey: forumKeys.topicPosts(topicId ?? 0), queryFn: () => forumApi.listTopicPosts(topicId as number), enabled: enabled && typeof topicId === 'number' })
}

export function useForumPost(id: number | null, enabled = true) {
  return useQuery({ queryKey: forumKeys.post(id ?? 0), queryFn: () => forumApi.getPost(id as number), enabled: enabled && typeof id === 'number' })
}

export function useForumReports(params?: ListParams, enabled = true) {
  return useQuery({ queryKey: forumKeys.reports(params), queryFn: () => forumApi.listReports(params), enabled })
}

export function useCreateForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({ mutationFn: (payload: ForumTopicPayload) => forumApi.createTopic(payload), onSuccess: invalidate })
}

export function useUpdateForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: Partial<ForumTopicPayload> }) => forumApi.updateTopic(id, payload),
    onSuccess: invalidate,
  })
}

export function useArchiveForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => forumApi.archiveTopic(id, reason),
    onSuccess: invalidate,
  })
}

export function useCloseForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => forumApi.closeTopic(id, reason),
    onSuccess: invalidate,
  })
}

export function useLockForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => forumApi.lockTopic(id, reason),
    onSuccess: invalidate,
  })
}

export function usePinForumTopic() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, isPinned, reason }: { id: number; isPinned: boolean; reason?: string }) => forumApi.pinTopic(id, isPinned, reason),
    onSuccess: invalidate,
  })
}

export function useCreateForumPost() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ topicId, payload }: { topicId: number; payload: ForumPostPayload }) => forumApi.createPost(topicId, payload),
    onSuccess: invalidate,
  })
}

export function useUpdateForumPost() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, content }: { id: number; content: string }) => forumApi.updatePost(id, content),
    onSuccess: invalidate,
  })
}

export function useHideForumPost() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason?: string }) => forumApi.hidePost(id, reason),
    onSuccess: invalidate,
  })
}

export function useReactToForumPost() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, reactionType }: { id: number; reactionType: 'LIKE' | 'HELPFUL' }) => forumApi.reactToPost(id, reactionType),
    onSuccess: invalidate,
  })
}

export function useReportForumPost() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ForumReportPayload }) => forumApi.reportPost(id, payload),
    onSuccess: invalidate,
  })
}

export function useUploadForumAttachment() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ postId, file }: { postId: number; file: File }) => forumApi.uploadAttachment(postId, file),
    onSuccess: invalidate,
  })
}

export function useReviewForumReport() {
  const invalidate = useInvalidateForum()
  return useMutation({
    mutationFn: ({ id, payload }: { id: number; payload: ForumReviewPayload }) => forumApi.reviewReport(id, payload),
    onSuccess: invalidate,
  })
}
