import Papa from 'papaparse'
import { demoActive, demoArchive } from './demoData'
import type { DashboardData, Invitation, InvitationStatus, SiteConfig } from './types'

const requiredColumns = [
  'invitation_id',
  'inviter_name',
  'invitee_name',
  'visit_start',
  'visit_end',
  'flight_origin',
  'flight_destination',
  'cabin_class',
  'airfare_twd',
  'other_expense_twd',
  'expected_total_twd',
  'status',
] as const

type CsvRow = Record<string, string>

function parseMoney(value: string): number {
  const normalized = value.replace(/[NT$,$\s]/g, '')
  const amount = Number(normalized)
  return Number.isFinite(amount) && amount >= 0 ? amount : 0
}

function normalizeStatus(value: string): InvitationStatus {
  const status = value.trim().toUpperCase()
  if (status === 'ACTIVE' || status === 'SUCCESS' || status === 'FAILED') return status
  throw new Error(`Unknown invitation status: ${value}`)
}

export function parseInvitationCsv(csv: string): Invitation[] {
  if (!csv.trim()) return []

  const parsed = Papa.parse<CsvRow>(csv, {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (header) => header.trim().toLowerCase(),
  })

  if (parsed.errors.length) {
    throw new Error(`CSV parsing failed: ${parsed.errors[0].message}`)
  }

  const fields = parsed.meta.fields ?? []
  const missing = requiredColumns.filter((column) => !fields.includes(column))
  if (missing.length) throw new Error(`Public data is missing columns: ${missing.join(', ')}`)

  return parsed.data.map((row) => ({
    invitationId: row.invitation_id.trim(),
    inviterName: row.inviter_name.trim(),
    inviteeName: row.invitee_name.trim(),
    visitStart: row.visit_start.trim(),
    visitEnd: row.visit_end.trim(),
    flightOrigin: row.flight_origin.trim(),
    flightDestination: row.flight_destination.trim(),
    cabinClass: row.cabin_class.trim(),
    airfareTwd: parseMoney(row.airfare_twd),
    otherExpenseTwd: parseMoney(row.other_expense_twd),
    expectedTotalTwd: parseMoney(row.expected_total_twd),
    status: normalizeStatus(row.status),
    createdAt: row.created_at?.trim() ?? '',
    updatedAt: row.updated_at?.trim() ?? '',
    closedAt: row.closed_at?.trim() ?? '',
  }))
}

async function fetchText(url: string): Promise<string> {
  const separator = url.includes('?') ? '&' : '?'
  const response = await fetch(`${url}${separator}_=${Date.now()}`, { cache: 'no-store' })
  if (!response.ok) throw new Error(`Data request failed (${response.status})`)
  return response.text()
}

export async function loadSiteConfig(): Promise<SiteConfig> {
  const response = await fetch(`${import.meta.env.BASE_URL}site-config.json`, { cache: 'no-store' })
  if (!response.ok) throw new Error('Site configuration could not be found.')
  return response.json() as Promise<SiteConfig>
}

export async function loadDashboardData(config: SiteConfig): Promise<DashboardData> {
  if (config.demoMode || !config.activeCsvUrl || !config.archiveCsvUrl) {
    return { active: demoActive, archive: demoArchive, lastUpdated: new Date() }
  }

  const [activeCsv, archiveCsv] = await Promise.all([
    fetchText(config.activeCsvUrl),
    fetchText(config.archiveCsvUrl),
  ])

  const active = parseInvitationCsv(activeCsv)
    .filter((item) => item.status === 'ACTIVE')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, 4)
  const archive = parseInvitationCsv(archiveCsv)
    .filter((item) => item.status !== 'ACTIVE')
    .sort((a, b) => b.closedAt.localeCompare(a.closedAt))

  return { active, archive, lastUpdated: new Date() }
}

export function buildFormUrl(config: SiteConfig, invitationId?: string): string {
  if (!config.googleFormUrl) return ''
  const url = new URL(config.googleFormUrl)
  url.searchParams.set('embedded', 'true')
  if (invitationId && config.googleFormInvitationIdEntry) {
    url.searchParams.set(`entry.${config.googleFormInvitationIdEntry}`, invitationId)
  }
  return url.toString()
}

export function formatTwd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'TWD',
    maximumFractionDigits: 0,
  }).format(value)
}
