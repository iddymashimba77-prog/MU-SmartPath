import { z } from 'zod'

export const topicTypeValues = ['QUESTION', 'DISCUSSION', 'ANNOUNCEMENT'] as const
export const topicStatusValues = ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'] as const

export const topicFormSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(255, 'Title is too long.'),
    description: z.string().trim().max(5000, 'Description is too long.').optional(),
    category: z.number().int().positive('Select a category.'),
    course: z.number().int().positive().nullable().optional(),
    academic_period: z.number().int().positive().nullable().optional(),
    topic_type: z.enum(topicTypeValues),
    status: z.enum(topicStatusValues),
    is_university_wide: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (!value.is_university_wide && !value.course) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['course'], message: 'Select a registered or assigned course.' })
    }
    if (value.is_university_wide && value.course) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['is_university_wide'], message: 'University-wide topics cannot be linked to a course.' })
    }
  })

export const postFormSchema = z.object({
  content: z.string().trim().min(1, 'Write a reply before submitting.').max(10000, 'Reply is too long.'),
})

export const reportFormSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a short reason.').max(100, 'Reason is too long.'),
  description: z.string().trim().max(2000, 'Description is too long.').optional(),
})

export function fieldErrorsFromZod(error: z.ZodError): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  for (const issue of error.issues) {
    const key = issue.path[0] ? String(issue.path[0]) : 'form'
    result[key] = [...(result[key] ?? []), issue.message]
  }
  return result
}
