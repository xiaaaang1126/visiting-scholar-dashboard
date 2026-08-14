export type InvitationStatus = 'ACTIVE' | 'SUCCESS' | 'FAILED'

export interface Invitation {
  invitationId: string
  inviterName: string
  inviteeName: string
  visitStart: string
  visitEnd: string
  flightOrigin: string
  flightDestination: string
  cabinClass: string
  airfareTwd: number
  otherExpenseTwd: number
  expectedTotalTwd: number
  status: InvitationStatus
  createdAt: string
  updatedAt: string
  closedAt: string
}

export interface SiteConfig {
  organizationName: string
  activeCsvUrl: string
  archiveCsvUrl: string
  googleFormUrl: string
  googleFormInvitationIdEntry: string
  demoMode: boolean
}

export interface DashboardData {
  active: Invitation[]
  archive: Invitation[]
  lastUpdated: Date
}
