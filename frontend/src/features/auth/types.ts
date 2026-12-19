import { z } from 'zod'

export const roleCodes = ['ADMIN', 'CR', 'LECTURER', 'OFFICER', 'STUDENT'] as const

export const roleCodeSchema = z.enum(roleCodes)

export const studentProfileSchema = z.object({
  id: z.number().int(),
  registration_number: z.string(),
  programme: z.number().int().nullable(),
  class_group: z.number().int().nullable(),
  status: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})

export const staffProfileSchema = z.object({
  id: z.number().int(),
  staff_number: z.string(),
  department: z.number().int().nullable(),
  status: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
})

export const userSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  email: z.string(),
  first_name: z.string(),
  last_name: z.string(),
  is_active: z.boolean(),
  roles: z.array(roleCodeSchema),
  student_profile: studentProfileSchema.nullable(),
  staff_profile: staffProfileSchema.nullable(),
})

export const loginCredentialsSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
})

export const loginResponseSchema = z.object({
  access: z.string(),
  user: userSchema,
})

export const refreshResponseSchema = z.object({
  access: z.string(),
})

export const messageResponseSchema = z.object({
  detail: z.string(),
})

export type RoleCode = z.infer<typeof roleCodeSchema>
export type StudentProfile = z.infer<typeof studentProfileSchema>
export type StaffProfile = z.infer<typeof staffProfileSchema>
export type AuthUser = z.infer<typeof userSchema>
export type LoginCredentials = z.infer<typeof loginCredentialsSchema>
export type LoginResponse = z.infer<typeof loginResponseSchema>
export type RefreshResponse = z.infer<typeof refreshResponseSchema>
