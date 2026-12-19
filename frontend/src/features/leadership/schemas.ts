import { z } from 'zod'

export const positionSchema = z.object({
  code: z.string().min(1, 'Code is required'),
  name: z.string().min(1, 'Name is required'),
  description: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})

export const leadershipAssignmentSchema = z.object({
  user: z.coerce.number().int().positive('User ID is required'),
  position: z.coerce.number().int().positive('Position is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
}).refine((v) => !v.end_date || v.end_date >= v.start_date, { message: 'End date cannot be before start date', path: ['end_date'] })

export const crAssignmentSchema = z.object({
  user: z.coerce.number().int().positive('Student user ID is required'),
  class_group: z.coerce.number().int().positive('Class group is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  start_date: z.string().min(1, 'Start date is required'),
  end_date: z.string().optional().nullable(),
  is_active: z.boolean().default(true),
}).refine((v) => !v.end_date || v.end_date >= v.start_date, { message: 'End date cannot be before start date', path: ['end_date'] })
