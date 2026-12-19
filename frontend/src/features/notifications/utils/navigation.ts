import { appPaths } from '@/routes/paths'
import type { NotificationRecord } from '../types'

export function notificationDestination(n: NotificationRecord): string {
  const type = (n.related_object_type || '').toLowerCase()
  const category = (n.category || '').toUpperCase()
  if (type.includes('appointment') || category === 'APPOINTMENT') return appPaths.appointments
  if (type.includes('queue') || category === 'QUEUE') return appPaths.appointments
  if (type.includes('timetable') || category === 'TIMETABLE') return appPaths.timetable
  if (type.includes('request') || category === 'REQUEST') return appPaths.requests
  if (type.includes('announcement') || category === 'ANNOUNCEMENT') return appPaths.planned('announcements')
  if (type.includes('discussion') || type.includes('forum')) {
    const postId = n.metadata?.post_id
    if (type.includes('post') && typeof postId === 'number') return appPaths.forumPost(postId)
    if (type.includes('post') && n.related_object_id) return appPaths.forumPost(n.related_object_id)
    const topicId = n.metadata?.topic_id
    if (typeof topicId === 'number') return `${appPaths.forum}/${topicId}`
    if (n.related_object_id) return `${appPaths.forum}/${n.related_object_id}`
    return appPaths.forum
  }
  // Unknown/unsupported related objects go to notifications page.
  return appPaths.notifications
}
