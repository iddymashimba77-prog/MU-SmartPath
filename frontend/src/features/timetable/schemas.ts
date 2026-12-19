import { z } from 'zod'
export const timetableFormSchema = z.object({
  course: z.coerce.number().int().positive('Course is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  class_group: z.coerce.number().int().positive('Class group is required'),
  lecturer: z.coerce.number().int().positive('Lecturer is required'),
  day_of_week: z.coerce.number().int().min(0).max(6),
  start_time: z.string().min(1,'Start time is required'),
  end_time: z.string().min(1,'End time is required'),
  venue: z.string().optional().default(''),
  session_type: z.enum(['LECTURE','TUTORIAL','PRACTICAL','SEMINAR','OTHER']),
  status: z.enum(['DRAFT','PUBLISHED','CANCELLED','RESCHEDULED']),
  notes: z.string().optional().default(''),
}).refine((v) => v.end_time > v.start_time, { message: 'End time must be after start time.', path: ['end_time'] })
export type TimetableFormValues = z.input<typeof timetableFormSchema>
