export interface LeadershipPosition {
  id: number
  code: string
  name: string
  description: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface LeadershipAssignment {
  id: number
  user: number
  position: number
  start_date: string
  end_date: string | null
  is_active: boolean
  assigned_at: string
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

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}

export type ListParams = Record<string, string | number | boolean | undefined>
