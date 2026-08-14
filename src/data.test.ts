import { describe, expect, it } from 'vitest'
import { buildFormUrl, formatTwd, parseInvitationCsv } from './data'
import type { SiteConfig } from './types'

const csv = `invitation_id,inviter_name,invitee_name,visit_start,visit_end,flight_origin,flight_destination,cabin_class,airfare_twd,other_expense_twd,expected_total_twd,status,created_at,updated_at,closed_at
VS-2026-001,王教授,"Prof. Rossi, Elena",2026-10-12,2026-10-18,FCO,TPE,經濟艙,"62,000",30000,92000,ACTIVE,2026-08-02T09:00:00+08:00,2026-08-12T14:30:00+08:00,`

describe('parseInvitationCsv', () => {
  it('解析含引號與千分位的公開資料', () => {
    const [record] = parseInvitationCsv(csv)
    expect(record.invitationId).toBe('VS-2026-001')
    expect(record.inviteeName).toBe('Prof. Rossi, Elena')
    expect(record.airfareTwd).toBe(62000)
    expect(record.expectedTotalTwd).toBe(92000)
    expect(record.status).toBe('ACTIVE')
  })

  it('缺少必要欄位時拒絕資料', () => {
    expect(() => parseInvitationCsv('invitation_id,status\nVS-1,ACTIVE')).toThrow('Public data is missing columns')
  })

  it('拒絕未知狀態', () => {
    expect(() => parseInvitationCsv(csv.replace(',ACTIVE,', ',PENDING,'))).toThrow('Unknown invitation status')
  })
})

describe('helpers', () => {
  it('建立含預填邀約編號的表單網址', () => {
    const config: SiteConfig = {
      organizationName: '測試', activeCsvUrl: '', archiveCsvUrl: '', demoMode: false,
      googleFormUrl: 'https://docs.google.com/forms/d/e/example/viewform',
      googleFormInvitationIdEntry: '123456',
    }
    const url = new URL(buildFormUrl(config, 'VS-2026-001'))
    expect(url.searchParams.get('embedded')).toBe('true')
    expect(url.searchParams.get('entry.123456')).toBe('VS-2026-001')
  })

  it('以新臺幣顯示整數金額', () => {
    expect(formatTwd(92000)).toContain('92,000')
  })
})
