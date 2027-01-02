/**
 * HubSpace — Google Sheets & Email Reminder Backend (Google Apps Script)
 * Paste this file into Extensions -> Apps Script inside your Google Sheet,
 * then click Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 */

var SHEET_SCHEMAS = {
  Departments: ['id', 'name', 'code', 'leadFocus', 'updatedAt'],
  Tasks: [
    'id',
    'departmentId',
    'title',
    'description',
    'dueDate',
    'dueTime',
    'intensity',
    'status',
    'assignee',
    'emailReminderEnabled',
    'reminderEmail',
    'reminderDaysBefore',
    'reminderDate',
    'reminderSent',
    'isTopPriority',
    'createdAt',
    'updatedAt',
    'departmentName',
  ],
  CalendarEvents: [
    'id',
    'departmentId',
    'title',
    'date',
    'startTime',
    'endTime',
    'eventType',
    'location',
    'notes',
    'updatedAt',
  ],
  YearlyProjects: [
    'id',
    'departmentId',
    'title',
    'academicYear',
    'targetMonth',
    'peopleInvolved',
    'notes',
    'autoRecreateNextYear',
    'checklistJson',
    'updatedAt',
    'departmentName',
    'isNewlyInitiated',
  ],
  BrainDump: [
    'id',
    'departmentId',
    'category',
    'content',
    'promotedToTask',
    'createdAt',
    'updatedAt',
  ],
  StaffProfiles: [
    'id',
    'departmentId',
    'departmentName',
    'name',
    'role',
    'adopterType',
    'teachHrs',
    'devHrs',
    'committeesJson',
    'customCommsJson',
    'cluster',
    'adhoc',
    'strengthsJson',
    'interests',
    'emerging',
    'winsJson',
    'challenge',
    'devRes',
    'connector',
    'externalTie',
    'resilience',
    'autoPref',
    'netBreadth',
    'task',
    'rationale',
    'vroomChoice',
    'createdAt',
    'updatedAt',
  ],
  Settings: ['key', 'value', 'updatedAt'],
  EmailLog: ['id', 'type', 'to', 'subject', 'status', 'note', 'sentAt'],
};

function getTargetSpreadsheet_() {
  var active = null;
  try {
    active = SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    active = null;
  }
  if (active) return active;

  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SPREADSHEET_ID');
  if (sheetId) {
    return SpreadsheetApp.openById(sheetId);
  }

  var created = SpreadsheetApp.create('HubSpace Workspace Data');
  props.setProperty('SPREADSHEET_ID', created.getId());
  return created;
}

function ensureSheet_(ss, name, headers) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  // Ensure newly added schema columns have headers in row 1 without touching existing data
  var existingCols = sheet.getLastColumn();
  if (existingCols < headers.length) {
    var existingHeaders =
      existingCols > 0 ? sheet.getRange(1, 1, 1, existingCols).getValues()[0] : [];
    var mergedHeaders = [];
    for (var i = 0; i < headers.length; i++) {
      mergedHeaders.push(existingHeaders[i] || headers[i]);
    }
    sheet.getRange(1, 1, 1, headers.length).setValues([mergedHeaders]);
  }
  return sheet;
}

var DATE_ONLY_COLUMNS = {
  dueDate: true,
  reminderDate: true,
  date: true,
};

var TIME_ONLY_COLUMNS = {
  dueTime: true,
  startTime: true,
  endTime: true,
};

function isAuthorized_(providedToken) {
  var expected = '';
  try {
    expected = String(PropertiesService.getScriptProperties().getProperty('SYNC_SECRET') || '').trim();
  } catch (err) {
    expected = '';
  }
  if (!expected) return true;
  return String(providedToken || '').trim() === expected;
}

function parseLocalDate_(raw) {
  if (!raw) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    var d = new Date(raw.getTime());
    d.setHours(0, 0, 0, 0);
    return d;
  }
  var str = String(raw).trim();
  if (!str) return null;
  var isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str);
  if (isoMatch) {
    var parsedLocal = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]));
    parsedLocal.setHours(0, 0, 0, 0);
    return isNaN(parsedLocal.getTime()) ? null : parsedLocal;
  }
  var parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed;
}

function readSheetObjects_(ss, name) {
  var headers = SHEET_SCHEMAS[name];
  var sheet = ensureSheet_(ss, name, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var tz = Session.getScriptTimeZone();
  var colCount = Math.max(sheet.getLastColumn(), headers.length);
  var headerRow = sheet.getRange(1, 1, 1, colCount).getValues()[0];
  var colIndices = [];
  for (var h = 0; h < headers.length; h++) {
    colIndices.push(findHeaderIndex_(headerRow, headers, headers[h]));
  }
  var idColIdx = colIndices[0] >= 0 ? colIndices[0] : 0;
  var values = sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[idColIdx] && row[idColIdx] !== 0) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var col = headers[j];
      var srcIdx = colIndices[j];
      var cell = srcIdx >= 0 && srcIdx < row.length ? row[srcIdx] : '';
      if (cell instanceof Date && !isNaN(cell.getTime())) {
        if (DATE_ONLY_COLUMNS[col]) {
          obj[col] = Utilities.formatDate(cell, tz, 'yyyy-MM-dd');
        } else if (TIME_ONLY_COLUMNS[col]) {
          obj[col] = Utilities.formatDate(cell, tz, 'HH:mm');
        } else {
          obj[col] = cell.toISOString();
        }
      } else {
        obj[col] = cell;
      }
    }
    rows.push(obj);
  }
  return rows;
}

function writeSheetObjects_(ss, name, items) {
  var headers = SHEET_SCHEMAS[name];
  var sheet = ensureSheet_(ss, name, headers);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.setFrozenRows(1);
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
  }
  if (!items || !items.length) return;

  var matrix = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var row = [];
    for (var j = 0; j < headers.length; j++) {
      var val = item[headers[j]];
      if (val === undefined || val === null) {
        row.push('');
      } else if (typeof val === 'object') {
        row.push(JSON.stringify(val));
      } else {
        row.push(val);
      }
    }
    matrix.push(row);
  }
  sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
}

function appendEmailLog_(ss, entry) {
  var headers = SHEET_SCHEMAS.EmailLog;
  var sheet = ensureSheet_(ss, 'EmailLog', headers);
  sheet.appendRow([
    entry.id || Utilities.getUuid().slice(0, 8),
    entry.type || 'task-reminder',
    entry.to || '',
    entry.subject || '',
    entry.status || 'sent',
    entry.note || '',
    entry.sentAt || new Date().toISOString(),
  ]);
}

function jsonResponse_(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  try {
    var token = (e && e.parameter && e.parameter.token) || '';
    if (!isAuthorized_(token)) {
      return jsonResponse_({
        ok: false,
        error: 'Unauthorized: invalid or missing sync passphrase.',
      });
    }
    var action = (e && e.parameter && e.parameter.action) || 'loadAll';
    var ss = getTargetSpreadsheet_();

    if (action === 'ping') {
      return jsonResponse_({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetUrl: ss.getUrl(),
        timestamp: new Date().toISOString(),
      });
    }

    return jsonResponse_({
      ok: true,
      spreadsheetId: ss.getId(),
      data: {
        departments: readSheetObjects_(ss, 'Departments'),
        tasks: readSheetObjects_(ss, 'Tasks'),
        calendarEvents: readSheetObjects_(ss, 'CalendarEvents'),
        yearlyProjects: readSheetObjects_(ss, 'YearlyProjects'),
        brainDump: readSheetObjects_(ss, 'BrainDump'),
        staffProfiles: readSheetObjects_(ss, 'StaffProfiles'),
        settings: readSheetObjects_(ss, 'Settings'),
        emailHistory: readSheetObjects_(ss, 'EmailLog'),
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = null;
  try {
    var bodyText = (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(bodyText);
    if (!isAuthorized_(payload.token)) {
      return jsonResponse_({
        ok: false,
        error: 'Unauthorized: invalid or missing sync passphrase.',
      });
    }
    var action = payload.action || 'syncAll';
    var ss = getTargetSpreadsheet_();

    if (action === 'syncAll') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);

      var data = payload.data || {};
      var incomingDeptNames = {};
      if (Array.isArray(data.departments)) {
        writeSheetObjects_(ss, 'Departments', data.departments);
        for (var di = 0; di < data.departments.length; di++) {
          var dObj = data.departments[di];
          if (!dObj || !dObj.id) continue;
          var dId = String(dObj.id).trim();
          var dName = String(dObj.name || dObj.code || dId).trim();
          incomingDeptNames[dId] = dName;
        }
      }
      function resolveIncomingDeptName_(scopeId, explicitName) {
        var cleanExplicit = String(explicitName || '').trim();
        if (cleanExplicit && cleanExplicit !== 'dept-a' && cleanExplicit !== 'dept-b') {
          return cleanExplicit;
        }
        var key = String(scopeId || '').trim();
        if (!key || key.toLowerCase() === 'shared') return 'General / Both Depts';
        return incomingDeptNames[key] || key;
      }
      if (data.tasks) {
        var enrichedTasks = data.tasks.map(function (t) {
          var copy = {};
          for (var tk in t) {
            if (Object.prototype.hasOwnProperty.call(t, tk)) copy[tk] = t[tk];
          }
          copy.departmentName = resolveIncomingDeptName_(t.departmentId, t.departmentName);
          return copy;
        });
        writeSheetObjects_(ss, 'Tasks', enrichedTasks);
      }
      if (data.calendarEvents) writeSheetObjects_(ss, 'CalendarEvents', data.calendarEvents);
      if (data.yearlyProjects) {
        var normalizedProjects = data.yearlyProjects.map(function (p) {
          return {
            id: p.id,
            departmentId: p.departmentId,
            title: p.title,
            academicYear: p.academicYear,
            targetMonth: p.targetMonth,
            peopleInvolved: p.peopleInvolved || 'HOD and DHOD',
            notes: p.notes || '',
            autoRecreateNextYear: p.autoRecreateNextYear !== false,
            checklistJson:
              typeof p.checklist === 'string'
                ? p.checklist
                : JSON.stringify(p.checklist || []),
            updatedAt: p.updatedAt || new Date().toISOString(),
            departmentName: resolveIncomingDeptName_(p.departmentId, p.departmentName),
            isNewlyInitiated: Boolean(p.isNewlyInitiated),
          };
        });
        writeSheetObjects_(ss, 'YearlyProjects', normalizedProjects);
      }
      if (data.brainDump) writeSheetObjects_(ss, 'BrainDump', data.brainDump);
      if (data.staffProfiles) {
        var normalizedStaff = data.staffProfiles.map(function (s) {
          return {
            id: s.id,
            departmentId: s.departmentId || 'dept-a',
            departmentName: resolveIncomingDeptName_(s.departmentId, s.departmentName),
            name: s.name || '',
            role: s.role || '',
            adopterType: s.adopterType || 'early_maj',
            teachHrs: s.teachHrs !== undefined && s.teachHrs !== '' ? Number(s.teachHrs) : 20,
            devHrs: s.devHrs !== undefined && s.devHrs !== '' ? Number(s.devHrs) : 1,
            committeesJson:
              typeof s.committees === 'string'
                ? s.committees
                : JSON.stringify(s.committees || []),
            customCommsJson:
              typeof s.customComms === 'string'
                ? s.customComms
                : JSON.stringify(s.customComms || []),
            cluster: s.cluster || '',
            adhoc: s.adhoc || '',
            strengthsJson:
              typeof s.strengths === 'string'
                ? s.strengths
                : JSON.stringify(s.strengths || []),
            interests: s.interests || '',
            emerging: s.emerging || '',
            winsJson:
              typeof s.wins === 'string' ? s.wins : JSON.stringify(s.wins || []),
            challenge: s.challenge || '',
            devRes: s.devRes || '',
            connector: s.connector === 'yes' ? 'yes' : 'no',
            externalTie: s.externalTie || '',
            resilience: s.resilience !== undefined && s.resilience !== '' ? Number(s.resilience) : 3,
            autoPref: s.autoPref !== undefined && s.autoPref !== '' ? Number(s.autoPref) : 3,
            netBreadth: s.netBreadth !== undefined && s.netBreadth !== '' ? Number(s.netBreadth) : 3,
            task: s.task || '',
            rationale: s.rationale || '',
            vroomChoice: s.vroomChoice || 'CII',
            createdAt: s.createdAt || new Date().toISOString(),
            updatedAt: s.updatedAt || new Date().toISOString(),
          };
        });
        writeSheetObjects_(ss, 'StaffProfiles', normalizedStaff);
      }
      if (data.settings) {
        var settingsToWrite = data.settings.slice();
        var hasDeptNamesSetting = false;
        for (var si = 0; si < settingsToWrite.length; si++) {
          if (settingsToWrite[si] && settingsToWrite[si].key === 'departmentNames') {
            hasDeptNamesSetting = true;
            break;
          }
        }
        if (!hasDeptNamesSetting && Object.keys(incomingDeptNames).length > 0) {
          settingsToWrite.push({
            key: 'departmentNames',
            value: JSON.stringify(incomingDeptNames),
            updatedAt: new Date().toISOString(),
          });
        }
        writeSheetObjects_(ss, 'Settings', settingsToWrite);
      }

      return jsonResponse_({
        ok: true,
        syncedAt: new Date().toISOString(),
        spreadsheetUrl: ss.getUrl(),
      });
    }

    if (action === 'clearEmailLog') {
      lock = LockService.getScriptLock();
      lock.waitLock(25000);
      writeSheetObjects_(ss, 'EmailLog', []);
      return jsonResponse_({ ok: true, clearedAt: new Date().toISOString() });
    }

    if (action === 'sendReminderEmail' || action === 'sendTestEmail') {
      var to = String(payload.to || '').trim();
      var isTest = action === 'sendTestEmail';
      var subject = String(
        payload.subject ||
          (isTest ? '[HubSpace] Test Email' : 'HubSpace Task Reminder')
      ).trim();
      var message = String(
        payload.message ||
          (isTest
            ? 'This is a test email from your HubSpace workspace. Email reminders via Google Apps Script are working.'
            : '')
      ).trim();
      if (!to || to.indexOf('@') === -1) {
        return jsonResponse_({ ok: false, error: 'Valid recipient email is required.' });
      }
      var sentAt = new Date().toISOString();
      MailApp.sendEmail({
        to: to,
        subject: subject,
        body: message,
      });
      var logEntry = {
        id: 'mail-' + Utilities.getUuid().slice(0, 8),
        type: isTest ? 'test' : 'task-reminder',
        to: to,
        subject: subject,
        status: 'sent',
        note: isTest ? 'Test email delivered' : 'Manual push reminder',
        sentAt: sentAt,
      };
      appendEmailLog_(ss, logEntry);
      return jsonResponse_({ ok: true, sentTo: to, sentAt: sentAt, logEntry: logEntry });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  } finally {
    if (lock) {
      try {
        lock.releaseLock();
      } catch (releaseErr) {
        // Ignore lock release errors
      }
    }
  }
}

/**
 * Builds a resilient map of departmentId -> exact Department Name entered in the app,
 * checking the Departments sheet (header-aware + positional fallback) AND Settings.departmentNames.
 */
function buildDepartmentNameMap_(ss, settingsRows) {
  var map = {};

  function register_(rawId, rawLabel) {
    var id = String(rawId || '').trim();
    var label = String(rawLabel || '').trim();
    if (!id || !label) return;
    if (label.toLowerCase() === 'dept-a' || label.toLowerCase() === 'dept-b') return;
    map[id] = label;
    map[id.toLowerCase()] = label;
  }

  // 1. Read from Settings.departmentNames JSON (always written on syncAll)
  if (Array.isArray(settingsRows)) {
    for (var s = 0; s < settingsRows.length; s++) {
      if (String(settingsRows[s].key || '').trim() === 'departmentNames' && settingsRows[s].value) {
        try {
          var parsed = JSON.parse(String(settingsRows[s].value));
          if (parsed && typeof parsed === 'object') {
            for (var pk in parsed) {
              if (Object.prototype.hasOwnProperty.call(parsed, pk)) {
                register_(pk, parsed[pk]);
              }
            }
          }
        } catch (err) {
          // Ignore malformed JSON
        }
      }
    }
  }

  // 2. Read from Departments sheet (case-insensitive tab lookup + actual row-1 header matching)
  var deptSheet = ss.getSheetByName('Departments');
  if (!deptSheet) {
    var allSheets = ss.getSheets();
    for (var sh = 0; sh < allSheets.length; sh++) {
      if (allSheets[sh].getName().trim().toLowerCase() === 'departments') {
        deptSheet = allSheets[sh];
        break;
      }
    }
  }

  if (deptSheet && deptSheet.getLastRow() > 1) {
    var colCount = Math.max(deptSheet.getLastColumn(), SHEET_SCHEMAS.Departments.length);
    var headerRow = deptSheet.getRange(1, 1, 1, colCount).getValues()[0];
    var idIdx = -1;
    var nameIdx = -1;
    var codeIdx = -1;

    for (var h = 0; h < headerRow.length; h++) {
      var hKey = String(headerRow[h] || '').trim().toLowerCase();
      if (idIdx === -1 && (hKey === 'id' || hKey === 'departmentid' || hKey === 'deptid')) {
        idIdx = h;
      } else if (
        nameIdx === -1 &&
        (hKey === 'name' || hKey === 'departmentname' || hKey === 'department')
      ) {
        nameIdx = h;
      } else if (codeIdx === -1 && (hKey === 'code' || hKey === 'shortcode')) {
        codeIdx = h;
      }
    }

    if (idIdx === -1) idIdx = 0;
    if (nameIdx === -1) nameIdx = 1;
    if (codeIdx === -1) codeIdx = 2;

    var deptValues = deptSheet
      .getRange(2, 1, deptSheet.getLastRow() - 1, colCount)
      .getValues();
    var positionalIds = ['dept-a', 'dept-b'];
    var nonEmptyRowIdx = 0;

    for (var r = 0; r < deptValues.length; r++) {
      var row = deptValues[r];
      var cellId = String(row[idIdx] || '').trim();
      var cellName = String(row[nameIdx] || '').trim();
      var cellCode = String(row[codeIdx] || '').trim();
      if (!cellId && !cellName && !cellCode) continue;

      var resolvedLabel = cellName || cellCode;
      if (cellId && resolvedLabel) {
        register_(cellId, resolvedLabel);
      }

      // Positional fallback in case row 1/2 IDs were manually edited in Google Sheets
      if (nonEmptyRowIdx < positionalIds.length) {
        var fallbackId = positionalIds[nonEmptyRowIdx];
        if (!map[fallbackId]) {
          register_(fallbackId, resolvedLabel || cellId);
        }
      }
      nonEmptyRowIdx++;
    }
  }

  return map;
}

/**
 * Helper: finds column index by reading row 1 headers (case-insensitive),
 * falling back to the default SHEET_SCHEMAS position.
 */
function findHeaderIndex_(headerRow, fallbackHeaders, targetKey) {
  var lowerTarget = String(targetKey || '').toLowerCase();
  for (var i = 0; i < headerRow.length; i++) {
    if (String(headerRow[i] || '').trim().toLowerCase() === lowerTarget) {
      return i;
    }
  }
  return fallbackHeaders.indexOf(targetKey);
}

/**
 * Installable Time-Driven Trigger:
 * Checks incomplete Tasks and incomplete dated YearlyProjects checklist steps whose
 * scheduled reminder date (defaulting to 3 days before due date) has been reached.
 * Sends a daily 7:00 AM digest email per recipient and repeats each morning until
 * the task or step is marked completed, while bumping updatedAt when marking reminderSent.
 */
function sendScheduledEmailReminders() {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getTargetSpreadsheet_();
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var tz = Session.getScriptTimeZone();
    var nowIso = new Date().toISOString();

    function formatDueStatus_(dueDate) {
      var formatted = Utilities.formatDate(dueDate, tz, 'dd MMM yyyy');
      var diffDays = Math.round((dueDate.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
      if (diffDays < 0) return 'OVERDUE — Due: ' + formatted;
      if (diffDays === 0) return 'Due TODAY: ' + formatted;
      return 'Due: ' + formatted;
    }

    // Read default reminder email & department names from Settings
    var defaultEmail = '';
    var settingsRows = readSheetObjects_(ss, 'Settings');
    for (var s = 0; s < settingsRows.length; s++) {
      if (String(settingsRows[s].key || '') === 'defaultReminderEmail') {
        defaultEmail = String(settingsRows[s].value || '').trim();
        break;
      }
    }

    // Build department lookup map from Departments sheet + Settings.departmentNames
    var deptNameById = buildDepartmentNameMap_(ss, settingsRows);

    function resolveDeptLabel_(rawDeptId, explicitDeptName) {
      var direct = String(explicitDeptName || '').trim();
      if (
        direct &&
        direct.toLowerCase() !== 'dept-a' &&
        direct.toLowerCase() !== 'dept-b' &&
        direct.toLowerCase() !== 'shared'
      ) {
        return direct;
      }
      var key = String(rawDeptId || '').trim();
      if (!key || key.toLowerCase() === 'shared') return 'General / Both Depts';
      return deptNameById[key] || deptNameById[key.toLowerCase()] || key;
    }

    var grouped = {};
    var taskRowIndicesToMark = [];
    var taskHeaders = SHEET_SCHEMAS.Tasks;
    var taskSheet = ensureSheet_(ss, 'Tasks', taskHeaders);
    var taskLastRow = taskSheet.getLastRow();
    var taskColCount = Math.max(taskSheet.getLastColumn(), taskHeaders.length);
    var taskHeaderRow = taskSheet.getRange(1, 1, 1, taskColCount).getValues()[0];
    var idxSent = findHeaderIndex_(taskHeaderRow, taskHeaders, 'reminderSent');
    var idxUpdatedAt = findHeaderIndex_(taskHeaderRow, taskHeaders, 'updatedAt');

    if (taskLastRow > 1) {
      var data = taskSheet.getRange(2, 1, taskLastRow - 1, taskColCount).getValues();
      var idxStatus = findHeaderIndex_(taskHeaderRow, taskHeaders, 'status');
      var idxDue = findHeaderIndex_(taskHeaderRow, taskHeaders, 'dueDate');
      var idxTitle = findHeaderIndex_(taskHeaderRow, taskHeaders, 'title');
      var idxDept = findHeaderIndex_(taskHeaderRow, taskHeaders, 'departmentId');
      var idxDeptName = findHeaderIndex_(taskHeaderRow, taskHeaders, 'departmentName');
      var idxIntensity = findHeaderIndex_(taskHeaderRow, taskHeaders, 'intensity');
      var idxEnabled = findHeaderIndex_(taskHeaderRow, taskHeaders, 'emailReminderEnabled');
      var idxEmail = findHeaderIndex_(taskHeaderRow, taskHeaders, 'reminderEmail');
      var idxDaysBefore = findHeaderIndex_(taskHeaderRow, taskHeaders, 'reminderDaysBefore');
      var idxReminderDate = findHeaderIndex_(taskHeaderRow, taskHeaders, 'reminderDate');

      for (var i = 0; i < data.length; i++) {
        var row = data[i];
        if (String(row[idxStatus] || '').trim().toLowerCase() === 'done') continue;
        if (String(row[idxEnabled]) !== 'true' && row[idxEnabled] !== true) continue;

        var recipient = String(row[idxEmail] || '').trim() || defaultEmail;
        if (!recipient || recipient.indexOf('@') === -1) continue;

        var dueDate = parseLocalDate_(row[idxDue]);
        if (!dueDate) continue;

        var triggerDate = null;
        var reminderRaw = idxReminderDate !== -1 ? row[idxReminderDate] : '';
        if (reminderRaw) {
          triggerDate = parseLocalDate_(reminderRaw);
        }
        if (!triggerDate) {
          var rawDays = idxDaysBefore !== -1 ? Number(row[idxDaysBefore]) : NaN;
          var daysBefore = !isNaN(rawDays) && rawDays >= 0 ? rawDays : 3;
          triggerDate = new Date(dueDate.getTime() - daysBefore * 24 * 60 * 60 * 1000);
          triggerDate.setHours(0, 0, 0, 0);
        }

        if (today.getTime() >= triggerDate.getTime()) {
          var deptLabel = resolveDeptLabel_(
            idxDept !== -1 ? row[idxDept] : 'shared',
            idxDeptName !== -1 ? row[idxDeptName] : ''
          );
          if (!grouped[recipient]) grouped[recipient] = [];
          grouped[recipient].push({
            dueMs: dueDate.getTime(),
            line:
              '- [' +
              deptLabel +
              ' | ' +
              (row[idxIntensity] || 'medium') +
              '] ' +
              row[idxTitle] +
              ' (' +
              formatDueStatus_(dueDate) +
              ')',
          });
          if (String(row[idxSent]) !== 'true' && row[idxSent] !== true) {
            taskRowIndicesToMark.push(i + 2);
          }
        }
      }
    }

    // Also scan YearlyProjects for incomplete dated checklist steps with emailReminderEnabled
    var ypHeaders = SHEET_SCHEMAS.YearlyProjects;
    var ypSheet = ensureSheet_(ss, 'YearlyProjects', ypHeaders);
    var ypLastRow = ypSheet.getLastRow();
    var ypColCount = Math.max(ypSheet.getLastColumn(), ypHeaders.length);
    var ypHeaderRow = ypSheet.getRange(1, 1, 1, ypColCount).getValues()[0];
    var idxYpDept = findHeaderIndex_(ypHeaderRow, ypHeaders, 'departmentId');
    var idxYpDeptName = findHeaderIndex_(ypHeaderRow, ypHeaders, 'departmentName');
    var idxYpTitle = findHeaderIndex_(ypHeaderRow, ypHeaders, 'title');
    var idxYpYear = findHeaderIndex_(ypHeaderRow, ypHeaders, 'academicYear');
    var idxYpChecklist = findHeaderIndex_(ypHeaderRow, ypHeaders, 'checklistJson');
    var idxYpUpdatedAt = findHeaderIndex_(ypHeaderRow, ypHeaders, 'updatedAt');
    var updatedProjectRows = [];

    if (ypLastRow > 1 && defaultEmail && defaultEmail.indexOf('@') !== -1) {
      var ypData = ypSheet.getRange(2, 1, ypLastRow - 1, ypColCount).getValues();
      for (var p = 0; p < ypData.length; p++) {
        var ypRow = ypData[p];
        var checklistRaw = ypRow[idxYpChecklist];
        if (!checklistRaw) continue;
        var steps = [];
        try {
          steps = JSON.parse(String(checklistRaw));
        } catch (parseErr) {
          continue;
        }
        if (!Array.isArray(steps) || steps.length === 0) continue;

        var projectModified = false;
        var ypDeptLabel = resolveDeptLabel_(
          idxYpDept !== -1 ? ypRow[idxYpDept] : 'shared',
          idxYpDeptName !== -1 ? ypRow[idxYpDeptName] : ''
        );
        for (var c = 0; c < steps.length; c++) {
          var step = steps[c];
          if (!step || step.done) continue;
          if (!step.dueDate || !step.emailReminderEnabled) continue;

          var stepDue = parseLocalDate_(step.dueDate);
          if (!stepDue) continue;

          var stepTrigger = new Date(stepDue.getTime() - 3 * 24 * 60 * 60 * 1000);
          stepTrigger.setHours(0, 0, 0, 0);

          if (today.getTime() >= stepTrigger.getTime()) {
            if (!grouped[defaultEmail]) grouped[defaultEmail] = [];
            grouped[defaultEmail].push({
              dueMs: stepDue.getTime(),
              line:
                '- [' +
                ypDeptLabel +
                ' | Yearly Task: ' +
                (ypRow[idxYpTitle] || 'Project') +
                ' (AY ' +
                (ypRow[idxYpYear] || '') +
                ')] ' +
                step.text +
                ' (Step ' +
                formatDueStatus_(stepDue) +
                ')',
            });
            if (!step.reminderSent) {
              step.reminderSent = true;
              projectModified = true;
            }
          }
        }

        if (projectModified) {
          updatedProjectRows.push({
            rowIndex: p + 2,
            checklistJson: JSON.stringify(steps),
          });
        }
      }
    }

    var recipients = Object.keys(grouped);
    for (var r = 0; r < recipients.length; r++) {
      var email = recipients[r];
      var entries = grouped[email].slice().sort(function (a, b) {
        return a.dueMs - b.dueMs;
      });
      var lines = entries.map(function (entry) {
        return entry.line;
      });
      var subject = 'HubSpace: Upcoming Reminders (' + lines.length + ')';
      var body =
        'Hello,\n\nHere are your upcoming / overdue incomplete individual tasks and yearly task steps:\n\n' +
        lines.join('\n') +
        '\n\nIncomplete items will continue to remind you daily at 7:00 AM until marked completed.\n\n— HubSpace Workspace';
      MailApp.sendEmail({
        to: email,
        subject: subject,
        body: body,
      });
      appendEmailLog_(ss, {
        id: 'digest-' + Utilities.getUuid().slice(0, 8),
        type: 'scheduled-digest',
        to: email,
        subject: subject,
        status: 'sent',
        note: lines.length + ' item(s) in scheduled 7:00 AM digest',
        sentAt: nowIso,
      });
    }

    for (var k = 0; k < taskRowIndicesToMark.length; k++) {
      if (idxSent !== -1) {
        taskSheet.getRange(taskRowIndicesToMark[k], idxSent + 1).setValue(true);
      }
      if (idxUpdatedAt !== -1) {
        taskSheet.getRange(taskRowIndicesToMark[k], idxUpdatedAt + 1).setValue(nowIso);
      }
    }
    for (var u = 0; u < updatedProjectRows.length; u++) {
      if (idxYpChecklist !== -1) {
        ypSheet
          .getRange(updatedProjectRows[u].rowIndex, idxYpChecklist + 1)
          .setValue(updatedProjectRows[u].checklistJson);
      }
      if (idxYpUpdatedAt !== -1) {
        ypSheet
          .getRange(updatedProjectRows[u].rowIndex, idxYpUpdatedAt + 1)
          .setValue(nowIso);
      }
    }
  } finally {
    try {
      lock.releaseLock();
    } catch (releaseErr) {
      // Ignore lock release errors
    }
  }
}

/**
 * One-time helper: Run this function once in Apps Script to schedule
 * sendScheduledEmailReminders() automatically every day at 7:00 AM.
 */
function setupDaily7amEmailTrigger() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'sendScheduledEmailReminders') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('sendScheduledEmailReminders')
    .timeBased()
    .everyDays(1)
    .atHour(7)
    .nearMinute(0)
    .create();
}
