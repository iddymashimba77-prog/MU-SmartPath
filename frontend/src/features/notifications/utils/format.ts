export function formatNotificationTime(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  const diff = Date.now() - d.getTime()
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs} hr ago`
  return d.toLocaleString()
}

export function categoryLabel(category: string): string {
  const map: Record<string,string> = { APPOINTMENT:'Appointment', QUEUE:'Queue', TIMETABLE:'Timetable', REQUEST:'Request', ANNOUNCEMENT:'Announcement', SYSTEM:'System' }
  return map[category.toUpperCase()] ?? category.replaceAll('_',' ')
}
