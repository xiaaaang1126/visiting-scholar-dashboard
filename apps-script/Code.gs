/**
 * 訪問學者邀約管理 — Google Apps Script
 *
 * 執行 setupProject() 前，請先在「專案設定 → 指令碼屬性」加入：
 * FORM_ID、PRIVATE_SPREADSHEET_ID、PUBLIC_SPREADSHEET_ID、ADMIN_EMAIL。
 */

const SETTINGS = Object.freeze({
  masterSheet: 'Invitations',
  processedSheet: 'Processed Responses',
  publicActiveSheet: 'ACTIVE_PUBLIC',
  publicArchiveSheet: 'ARCHIVE_PUBLIC',
  maxActive: 4,
  actionTitle: 'Submission type',
  createAction: 'Add an invitation',
  closeAction: 'Report an outcome',
  inviterNameTitle: 'Inviter name',
  inviteeNameTitle: 'Invitee name',
  visitStartTitle: 'Expected arrival date',
  visitEndTitle: 'Expected departure date',
  flightOriginTitle: 'Flight origin',
  flightDestinationTitle: 'Flight destination',
  cabinClassTitle: 'Cabin class',
  airfareTitle: 'Estimated airfare (TWD)',
  otherExpenseTitle: 'Other estimated expenses (TWD)',
  invitationIdTitle: 'Invitation ID',
  resultTitle: 'Invitation outcome',
})

const MASTER_HEADERS = [
  'invitation_id', 'inviter_name', 'inviter_email', 'invitee_name',
  'visit_start', 'visit_end', 'flight_origin', 'flight_destination',
  'cabin_class', 'airfare_twd', 'other_expense_twd', 'expected_total_twd',
  'status', 'created_at', 'updated_at', 'closed_at', 'source_response_id',
]

const PUBLIC_HEADERS = MASTER_HEADERS.filter((header) => header !== 'inviter_email' && header !== 'source_response_id')
const PROCESSED_HEADERS = ['response_id', 'processed_at', 'outcome', 'message']

function setupProject() {
  const properties = requiredProperties_()
  const privateBook = SpreadsheetApp.openById(properties.PRIVATE_SPREADSHEET_ID)
  const publicBook = SpreadsheetApp.openById(properties.PUBLIC_SPREADSHEET_ID)

  ensureSheet_(privateBook, SETTINGS.masterSheet, MASTER_HEADERS)
  ensureSheet_(privateBook, SETTINGS.processedSheet, PROCESSED_HEADERS)
  ensureSheet_(publicBook, SETTINGS.publicActiveSheet, PUBLIC_HEADERS)
  ensureSheet_(publicBook, SETTINGS.publicArchiveSheet, PUBLIC_HEADERS)
  installFormTrigger_(properties.FORM_ID)
  syncPublicSheets_()

  console.log('Setup complete. Publish the ACTIVE_PUBLIC and ARCHIVE_PUBLIC sheets to the web.')
}

function onFormSubmit(e) {
  if (!e || !e.response) throw new Error('This function must be run by a Google Form submission trigger.')

  const lock = LockService.getScriptLock()
  lock.waitLock(30000)

  try {
    const response = e.response
    const responseId = response.getId()
    if (isProcessed_(responseId)) return

    const answers = responseAnswers_(response)
    const email = String(response.getRespondentEmail() || '').trim().toLowerCase()
    if (!email) return finish_(responseId, 'REJECTED_NO_EMAIL', 'A verified email address was not available.', '')

    const action = text_(answers[SETTINGS.actionTitle])
    if (action === SETTINGS.createAction) processCreate_(answers, email, responseId)
    else if (action === SETTINGS.closeAction) processClose_(answers, email, responseId)
    else finish_(responseId, 'REJECTED_INVALID_ACTION', `Unknown submission type: ${action}`, email)
  } catch (error) {
    notifyAdmin_('Visiting scholar submission failed', error && error.stack ? error.stack : String(error))
    throw error
  } finally {
    lock.releaseLock()
  }
}

function processCreate_(answers, email, responseId) {
  const master = masterSheet_()
  const records = records_(master, MASTER_HEADERS)
  const activeCount = records.filter((record) => record.status === 'ACTIVE').length

  if (activeCount >= SETTINGS.maxActive) {
    finish_(responseId, 'REJECTED_CAPACITY', 'All four invitation slots are currently in use. Close one record before adding another.', email)
    return
  }

  const start = date_(answers[SETTINGS.visitStartTitle], SETTINGS.visitStartTitle)
  const end = date_(answers[SETTINGS.visitEndTitle], SETTINGS.visitEndTitle)
  if (end.getTime() < start.getTime()) {
    finish_(responseId, 'REJECTED_INVALID_DATE', 'The expected departure date cannot be earlier than the arrival date.', email)
    return
  }

  const airfare = money_(answers[SETTINGS.airfareTitle], SETTINGS.airfareTitle)
  const other = money_(answers[SETTINGS.otherExpenseTitle], SETTINGS.otherExpenseTitle)
  const now = new Date()
  const invitationId = nextInvitationId_(records, now)
  const row = {
    invitation_id: invitationId,
    inviter_name: requiredText_(answers[SETTINGS.inviterNameTitle], SETTINGS.inviterNameTitle),
    inviter_email: email,
    invitee_name: requiredText_(answers[SETTINGS.inviteeNameTitle], SETTINGS.inviteeNameTitle),
    visit_start: isoDate_(start),
    visit_end: isoDate_(end),
    flight_origin: requiredText_(answers[SETTINGS.flightOriginTitle], SETTINGS.flightOriginTitle),
    flight_destination: requiredText_(answers[SETTINGS.flightDestinationTitle], SETTINGS.flightDestinationTitle),
    cabin_class: requiredText_(answers[SETTINGS.cabinClassTitle], SETTINGS.cabinClassTitle),
    airfare_twd: airfare,
    other_expense_twd: other,
    expected_total_twd: airfare + other,
    status: 'ACTIVE',
    created_at: now.toISOString(),
    updated_at: now.toISOString(),
    closed_at: '',
    source_response_id: responseId,
  }

  master.appendRow(MASTER_HEADERS.map((header) => row[header]))
  syncPublicSheets_()
  finish_(responseId, 'CREATED', `Invitation ${invitationId} has been created.`, email)
}

function processClose_(answers, email, responseId) {
  const master = masterSheet_()
  const invitationId = requiredText_(answers[SETTINGS.invitationIdTitle], SETTINGS.invitationIdTitle).toUpperCase()
  const result = requiredText_(answers[SETTINGS.resultTitle], SETTINGS.resultTitle)
  const status = result === 'Successful' ? 'SUCCESS' : result === 'Unsuccessful' ? 'FAILED' : ''
  if (!status) return finish_(responseId, 'REJECTED_INVALID_RESULT', `Unknown invitation outcome: ${result}`, email)

  const rows = master.getDataRange().getValues()
  const header = rows[0].map(String)
  const idIndex = header.indexOf('invitation_id')
  const emailIndex = header.indexOf('inviter_email')
  const statusIndex = header.indexOf('status')
  const updatedIndex = header.indexOf('updated_at')
  const closedIndex = header.indexOf('closed_at')
  const rowIndex = rows.findIndex((row, index) => index > 0 && String(row[idIndex]).toUpperCase() === invitationId)

  if (rowIndex < 1) return finish_(responseId, 'REJECTED_NOT_FOUND', `Invitation ${invitationId} could not be found.`, email)
  if (String(rows[rowIndex][emailIndex]).toLowerCase() !== email) {
    return finish_(responseId, 'REJECTED_NOT_OWNER', 'Only the original inviter can report this invitation outcome.', email)
  }
  if (String(rows[rowIndex][statusIndex]) !== 'ACTIVE') {
    return finish_(responseId, 'REJECTED_ALREADY_CLOSED', `Invitation ${invitationId} has already been closed.`, email)
  }

  const now = new Date().toISOString()
  master.getRange(rowIndex + 1, statusIndex + 1).setValue(status)
  master.getRange(rowIndex + 1, updatedIndex + 1).setValue(now)
  master.getRange(rowIndex + 1, closedIndex + 1).setValue(now)
  SpreadsheetApp.flush()
  syncPublicSheets_()
  finish_(responseId, 'CLOSED', `Invitation ${invitationId} has been marked ${result.toLowerCase()}.`, email)
}

function syncPublicSheets_() {
  const properties = requiredProperties_()
  const records = records_(masterSheet_(), MASTER_HEADERS)
  const publicBook = SpreadsheetApp.openById(properties.PUBLIC_SPREADSHEET_ID)
  const active = records.filter((record) => record.status === 'ACTIVE')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
    .slice(0, SETTINGS.maxActive)
  const archive = records.filter((record) => record.status === 'SUCCESS' || record.status === 'FAILED')
    .sort((a, b) => String(b.closed_at).localeCompare(String(a.closed_at)))

  writePublicSheet_(ensureSheet_(publicBook, SETTINGS.publicActiveSheet, PUBLIC_HEADERS), active)
  writePublicSheet_(ensureSheet_(publicBook, SETTINGS.publicArchiveSheet, PUBLIC_HEADERS), archive)
}

function writePublicSheet_(sheet, records) {
  sheet.clearContents()
  const values = [PUBLIC_HEADERS].concat(records.map((record) => PUBLIC_HEADERS.map((header) => record[header])))
  sheet.getRange(1, 1, values.length, PUBLIC_HEADERS.length).setValues(values)
  sheet.setFrozenRows(1)
  sheet.autoResizeColumns(1, PUBLIC_HEADERS.length)
}

function installFormTrigger_(formId) {
  ScriptApp.getProjectTriggers()
    .filter((trigger) => trigger.getHandlerFunction() === 'onFormSubmit')
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger))
  ScriptApp.newTrigger('onFormSubmit').forForm(FormApp.openById(formId)).onFormSubmit().create()
}

function ensureSheet_(book, name, headers) {
  const sheet = book.getSheetByName(name) || book.insertSheet(name)
  const current = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(String)
  if (current.join('|') !== headers.join('|')) sheet.getRange(1, 1, 1, headers.length).setValues([headers])
  sheet.setFrozenRows(1)
  return sheet
}

function records_(sheet, headers) {
  const values = sheet.getDataRange().getValues()
  if (values.length <= 1) return []
  const actualHeaders = values[0].map(String)
  return values.slice(1).filter((row) => row.some((cell) => cell !== '')).map((row) => {
    const record = {}
    headers.forEach((header) => { record[header] = row[actualHeaders.indexOf(header)] })
    return record
  })
}

function responseAnswers_(response) {
  const answers = {}
  response.getItemResponses().forEach((itemResponse) => {
    answers[itemResponse.getItem().getTitle()] = itemResponse.getResponse()
  })
  return answers
}

function nextInvitationId_(records, now) {
  const year = Utilities.formatDate(now, Session.getScriptTimeZone(), 'yyyy')
  const sequence = records.filter((record) => String(record.invitation_id).startsWith(`VS-${year}-`))
    .map((record) => Number(String(record.invitation_id).split('-')[2]) || 0)
    .reduce((max, value) => Math.max(max, value), 0) + 1
  return `VS-${year}-${String(sequence).padStart(3, '0')}`
}

function isProcessed_(responseId) {
  return records_(processedSheet_(), PROCESSED_HEADERS).some((record) => String(record.response_id) === responseId)
}

function finish_(responseId, outcome, message, recipient) {
  processedSheet_().appendRow([responseId, new Date().toISOString(), outcome, message])
  if (recipient) {
    const success = outcome === 'CREATED' || outcome === 'CLOSED'
    MailApp.sendEmail(recipient, success ? 'Visiting scholar invitation updated' : 'Visiting scholar submission not accepted', message)
  }
  if (outcome.indexOf('REJECTED_') === 0) notifyAdmin_('Visiting scholar submission not accepted', `${recipient}\n${message}`)
}

function notifyAdmin_(subject, body) {
  const email = PropertiesService.getScriptProperties().getProperty('ADMIN_EMAIL')
  if (email) MailApp.sendEmail(email, subject, body)
}

function masterSheet_() {
  const id = requiredProperties_().PRIVATE_SPREADSHEET_ID
  return ensureSheet_(SpreadsheetApp.openById(id), SETTINGS.masterSheet, MASTER_HEADERS)
}

function processedSheet_() {
  const id = requiredProperties_().PRIVATE_SPREADSHEET_ID
  return ensureSheet_(SpreadsheetApp.openById(id), SETTINGS.processedSheet, PROCESSED_HEADERS)
}

function requiredProperties_() {
  const store = PropertiesService.getScriptProperties()
  const keys = ['FORM_ID', 'PRIVATE_SPREADSHEET_ID', 'PUBLIC_SPREADSHEET_ID', 'ADMIN_EMAIL']
  const result = {}
  keys.forEach((key) => {
    result[key] = store.getProperty(key)
    if (!result[key]) throw new Error(`Missing script property: ${key}`)
  })
  return result
}

function text_(value) {
  return Array.isArray(value) ? String(value[0] || '').trim() : String(value || '').trim()
}

function requiredText_(value, label) {
  const result = text_(value)
  if (!result) throw new Error(`${label} is required.`)
  return result
}

function money_(value, label) {
  const normalized = text_(value).replace(/[NT$,$\s]/g, '')
  const number = Number(normalized)
  if (!Number.isFinite(number) || number < 0) throw new Error(`${label} must be a non-negative number.`)
  return Math.round(number)
}

function date_(value, label) {
  const raw = Array.isArray(value) ? value[0] : value
  const date = raw instanceof Date ? raw : new Date(raw)
  if (Number.isNaN(date.getTime())) throw new Error(`${label} is not a valid date.`)
  return date
}

function isoDate_(date) {
  return Utilities.formatDate(date, Session.getScriptTimeZone(), 'yyyy-MM-dd')
}
