import { z } from 'zod'

export const campusSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  address: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})
export const facultySchema = z.object({
  campus: z.coerce.number().int().positive('Campus is required'),
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  description: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})
export const departmentSchema = z.object({
  faculty: z.coerce.number().int().positive('Faculty is required'),
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  description: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})
export const programmeSchema = z.object({
  department: z.coerce.number().int().positive('Department is required'),
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  description: z.string().optional().default(''),
  duration_years: z.coerce.number().int().positive('Duration is required'),
  is_active: z.boolean().default(true),
})
export const periodSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  academic_year: z.string().min(1, 'Academic year is required'),
  period_type: z.enum(['SEMESTER', 'TRIMESTER', 'QUARTER', 'ANNUAL']),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().min(1, 'End date is required'),
  is_current: z.boolean().default(false),
  is_active: z.boolean().default(true),
})
export const courseSchema = z.object({
  department: z.coerce.number().int().positive('Department is required'),
  name: z.string().min(1, 'Name is required'),
  code: z.string().min(1, 'Code is required'),
  description: z.string().optional().default(''),
  credit_units: z.coerce.number().int().min(0, 'Credit units required'),
  is_active: z.boolean().default(true),
})
export const classGroupSchema = z.object({
  programme: z.coerce.number().int().positive('Programme is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  name: z.string().min(1, 'Name is required'),
  year_of_study: z.coerce.number().int().positive('Year of study is required'),
  group_code: z.string().min(1, 'Group code is required'),
  is_active: z.boolean().default(true),
})
export const enrolmentSchema = z.object({
  student: z.coerce.number().int().positive('Student is required'),
  course: z.coerce.number().int().positive('Course is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  class_group: z.coerce.number().int().positive('Class group is required'),
  is_active: z.boolean().default(true),
})
export const assignmentSchema = z.object({
  lecturer: z.coerce.number().int().positive('Lecturer is required'),
  course: z.coerce.number().int().positive('Course is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  class_group: z.coerce.number().int().positive('Class group is required'),
  is_active: z.boolean().default(true),
})
