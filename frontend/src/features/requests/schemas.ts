import { z } from 'zod'
export const createRequestSchema = z.object({
  category: z.coerce.number().int().positive('Category is required'),
  class_group: z.coerce.number().int().positive('Class group is required'),
  academic_period: z.coerce.number().int().positive('Academic period is required'),
  subject: z.string().min(1, 'Subject is required').max(200),
  description: z.string().min(1, 'Description is required'),
  priority: z.enum(['LOW','NORMAL','HIGH','URGENT']).default('NORMAL'),
})
export const noteSchema = z.object({ note: z.string().optional().default('') })
export const forwardSchema = z.object({ responsible_officer_id: z.coerce.number().int().positive('Responsible user ID is required'), note: z.string().optional().default('') })
export const respondSchema = z.object({ response_text: z.string().min(1, 'Response is required') })
