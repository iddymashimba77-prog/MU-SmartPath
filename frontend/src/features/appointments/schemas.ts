import { z } from 'zod'
export const createAppointmentSchema = z.object({
  staff: z.coerce.number().int().positive('Staff user ID is required'),
  booking_mode: z.enum(['STUDENT_SELECT','STAFF_ASSIGN']),
  purpose: z.string().min(1,'Purpose is required'),
  class_group: z.coerce.number().int().optional(),
  academic_period: z.coerce.number().int().optional(),
})
export const availabilitySchema = z.object({
  staff: z.coerce.number().int().positive().optional(),
  date: z.string().optional(),
  day_of_week: z.coerce.number().int().min(0).max(6).optional(),
  start_time: z.string().min(1,'Start time required'),
  end_time: z.string().min(1,'End time required'),
  slot_duration_minutes: z.coerce.number().int().positive().default(30),
  max_appointments_per_slot: z.coerce.number().int().positive().default(1),
  location: z.string().optional().default(''),
  meeting_method: z.string().optional().default(''),
  is_active: z.boolean().default(true),
})
