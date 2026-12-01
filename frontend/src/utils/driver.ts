export function isDriver(pekerjaan?: string | null): boolean {
  return ['SUPIR TRUCK', 'SUPIR TRAILER'].includes((pekerjaan || '').trim().replace(/\s+/g, ' ').toUpperCase())
}
