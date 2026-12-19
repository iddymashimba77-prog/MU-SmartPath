import { apiClient } from '@/lib/api/client'
import { endpoints } from '@/lib/api/endpoints'
import type { AppointmentRecord, AppointmentSlot, AvailabilityException, ListParams, PaginatedResponse, QueueEntry, StaffAvailability } from '../types'

async function list<T>(url: string, params?: ListParams): Promise<PaginatedResponse<T>> { const { data } = await apiClient.get<PaginatedResponse<T>>(url, { params }); return data }
async function getOne<T>(url: string): Promise<T> { const { data } = await apiClient.get<T>(url); return data }
async function post<T>(url: string, payload?: unknown): Promise<T> { const { data } = await apiClient.post<T>(url, payload); return data }

export const appointmentsApi = {
  listAppointments: (params?: ListParams) => list<AppointmentRecord>(endpoints.appointments.appointments, params),
  getAppointment: (id: number) => getOne<AppointmentRecord>(endpoints.appointments.detail(id)),
  createAppointment: (payload: any) => post<AppointmentRecord>(endpoints.appointments.appointments, payload),
  crReview: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.crReview(id), payload),
  forward: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.forward(id), payload),
  approve: (id: number, payload: { note?: string; booking_mode?: string }) => post<AppointmentRecord>(endpoints.appointments.approve(id), payload),
  assignSlot: (id: number, payload: { slot_id: number; note?: string }) => post<AppointmentRecord>(endpoints.appointments.assignSlot(id), payload),
  selectSlot: (id: number, payload: { slot_id: number; note?: string }) => post<AppointmentRecord>(endpoints.appointments.selectSlot(id), payload),
  reschedule: (id: number, payload: { slot_id: number; note?: string }) => post<AppointmentRecord>(endpoints.appointments.reschedule(id), payload),
  cancel: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.cancel(id), payload),
  complete: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.complete(id), payload),
  noShow: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.noShow(id), payload),
  reject: (id: number, payload: { note?: string }) => post<AppointmentRecord>(endpoints.appointments.reject(id), payload),

  listAvailability: (params?: ListParams) => list<StaffAvailability>(endpoints.appointments.availability, params),
  createAvailability: (payload: any) => post<StaffAvailability>(endpoints.appointments.availability, payload),
  updateAvailability: async (id: number, payload: any) => { const { data } = await apiClient.patch<StaffAvailability>(`${endpoints.appointments.availability}${id}/`, payload); return data },
  generateSlots: (id: number, payload: { start_date: string; end_date: string }) => post<{created:number}>(`${endpoints.appointments.availability}${id}/generate-slots/`, payload),

  listExceptions: (params?: ListParams) => list<AvailabilityException>(endpoints.appointments.availabilityExceptions, params),
  createException: (payload: any) => post<AvailabilityException>(endpoints.appointments.availabilityExceptions, payload),

  listSlots: (params?: ListParams) => list<AppointmentSlot>(endpoints.appointments.slots, params),
  markSlotUnavailable: (id: number) => post<AppointmentSlot>(`${endpoints.appointments.slots}${id}/mark-unavailable/`, {}),

  listQueue: (params?: ListParams) => list<QueueEntry>(endpoints.appointments.queues, params),
  checkIn: (payload: { appointment_id: number }) => post<QueueEntry>(`${endpoints.appointments.queues}check-in/`, payload),
  callNext: (payload: { staff_id?: number; service_date?: string }) => post<QueueEntry>(`${endpoints.appointments.queues}call-next/`, payload),
  queueStartServing: (id: number) => post<QueueEntry>(`${endpoints.appointments.queues}${id}/start-serving/`, {}),
  queueComplete: (id: number) => post<QueueEntry>(`${endpoints.appointments.queues}${id}/complete/`, {}),
  queueSkip: (id: number) => post<QueueEntry>(`${endpoints.appointments.queues}${id}/skip/`, {}),
  queueNoShow: (id: number) => post<QueueEntry>(`${endpoints.appointments.queues}${id}/no-show/`, {}),
  queueCancel: (id: number) => post<QueueEntry>(`${endpoints.appointments.queues}${id}/cancel/`, {}),
}
