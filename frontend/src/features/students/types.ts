export interface UserRole {
  id: number
  role: { id: number; code: string; name: string }
}

export interface StudentProfile {
  id: number
  registration_number: string
  programme: number | null
  class_group: number | null
  status: 'ACTIVE' | 'SUSPENDED' | 'GRADUATED'
  created_at: string
  updated_at: string
}

export interface StaffProfile {
  id: number
  staff_number: string
  department: number | null
  status: 'ACTIVE' | 'INACTIVE'
  created_at: string
  updated_at: string
}

export interface UserRecord {
  id: number
  username: string
  email: string
  first_name: string
  last_name: string
  is_active: boolean
  roles: string[]
  student_profile: StudentProfile | null
  staff_profile: StaffProfile | null
}

export interface PaginatedResponse<T> {
  count: number
  next: string | null
  previous: string | null
  results: T[]
}
