import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { LoadingState } from '@/components/ui/LoadingState'
import { DashboardErrorState } from '@/features/dashboards/shared/components'
import { NotFoundPage } from '@/routes/pages/NotFoundPage'
import { appPaths } from '@/routes/paths'
import { useForumPost } from '../hooks/useForum'

export function ForumPostRedirectPage() {
  const params = useParams()
  const navigate = useNavigate()
  const rawId = Number(params.postId)
  const postId = Number.isInteger(rawId) && rawId > 0 ? rawId : null
  const postQ = useForumPost(postId)

  useEffect(() => {
    if (!postQ.data) return
    navigate(`${appPaths.forum}/${postQ.data.topic}#post-${postQ.data.id}`, { replace: true })
  }, [navigate, postQ.data])

  if (!postId) {
    return <NotFoundPage />
  }

  if (postQ.isLoading) {
    return <LoadingState label="Opening post" />
  }

  if (postQ.error) {
    return <DashboardErrorState error={postQ.error} onRetry={() => void postQ.refetch()} />
  }

  return <LoadingState label="Opening discussion" />
}
