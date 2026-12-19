export type AppointmentStatus = 'REQUESTED'|'CR_REVIEW'|'FORWARDED_TO_STAFF'|'APPROVED'|'ASSIGNED'|'CONFIRMED'|'COMPLETED'|'CANCELLED'|'REJECTED'|'NO_SHOW'
export type BookingMode = 'STUDENT_SELECT'|'STAFF_ASSIGN'
export type SlotStatus = 'AVAILABLE'|'RESERVED'|'BOOKED'|'CANCELLED'|'UNAVAILABLE'
export type QueueStatus = 'WAITING'|'CALLED'|'SERVING'|'COMPLETED'|'CANCELLED'|'NO_SHOW'|'SKIPPED'

export interface StaffAvailability {
  id: number; staff: number; staff_name?: string; date: string | null; day_of_week: number | null;
  start_time: string; end_time: string; slot_duration_minutes: number; max_appointments_per_slot: number;
  location: string; meeting_method: string; is_active: boolean; created_at: string; updated_at: string;
}
export interface AvailabilityException { id: number; staff: number; date: string; start_time: string | null; end_time: string | null; reason: string; is_full_day: boolean; created_at: string }
export interface AppointmentSlot {
  id: number; availability: number; staff: number; staff_name?: string; date: string; start_time: string; end_time: string;
  capacity: number; booked_count: number; status: SlotStatus; created_at: string; updated_at: string;
}
export interface AppointmentHistory { id: number; action: string; previous_status: string; new_status: string; note: string; actor: number; actor_name: string; created_at: string }
export interface AppointmentRecord {
  id: number; student: number; student_name: string; staff: number; staff_name: string; routed_through_cr: number | null;
  class_group: number | null; academic_period: number | null; slot: number | null; booking_mode: BookingMode;
  appointment_date: string | null; start_time: string | null; end_time: string | null; purpose: string; location: string; meeting_method: string;
  status: AppointmentStatus; requested_at: string; confirmed_at: string | null; cancelled_at: string | null; cancelled_by: number | null;
  cancel_reason: string; completed_at: string | null; updated_at: string; history: AppointmentHistory[];
}
export interface QueueEntry {
  id: number; appointment: number; staff: number; staff_name?: string; student_name?: string; service_date: string; queue_number: number; status: QueueStatus;
  checked_in_at: string; called_at: string | null; service_started_at: string | null; completed_at: string | null; no_show_at: string | null; note: string; updated_at: string;
}
export interface PaginatedResponse<T> { count: number; next: string | null; previous: string | null; results: T[] }
export type ListParams = Record<string, string | number | boolean | undefined>
