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

function readSheetObjects_(ss, name) {
  var headers = SHEET_SCHEMAS[name];
  var sheet = ensureSheet_(ss, name, headers);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  var tz = Session.getScriptTimeZone();
  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    if (!row[0] && row[0] !== 0) continue;
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      var col = headers[j];
      var cell = row[j];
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
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    sheet.getRange(2, 1, lastRow - 1, headers.length).clearContent();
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
  try {
    var bodyText = (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(bodyText);
    var action = payload.action || 'syncAll';
    var ss = getTargetSpreadsheet_();

    if (action === 'syncAll') {
      var data = payload.data || {};
      if (data.departments) writeSheetObjects_(ss, 'Departments', data.departments);
      if (data.tasks) writeSheetObjects_(ss, 'Tasks', data.tasks);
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
          };
        });
        writeSheetObjects_(ss, 'YearlyProjects', normalizedProjects);
      }
      if (data.brainDump) writeSheetObjects_(ss, 'BrainDump', data.brainDump);
      if (data.settings) writeSheetObjects_(ss, 'Settings', data.settings);

      return jsonResponse_({
        ok: true,
        syncedAt: new Date().toISOString(),
        spreadsheetUrl: ss.getUrl(),
      });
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
  }
}

/**
 * Installable Time-Driven Trigger:
 * Checks Tasks and dated YearlyProjects checklist steps whose scheduled reminder date
 * (defaulting to 3 days before due date) has been reached, sends a 7:00 AM digest email
 * per recipient, and marks reminderSent = true.
 */
function sendScheduledEmailReminders() {
  var ss = getTargetSpreadsheet_();
  var today = new Date();
  today.setHours(0, 0, 0, 0);

  // Read default reminder email from Settings
  var defaultEmail = '';
  var settingsRows = readSheetObjects_(ss, 'Settings');
  for (var s = 0; s < settingsRows.length; s++) {
    if (String(settingsRows[s].key || '') === 'defaultReminderEmail') {
      defaultEmail = String(settingsRows[s].value || '').trim();
      break;
    }
  }

  // Build department lookup map from the Departments sheet (matches exact names entered in the app)
  var deptNameById = {};
  var deptRows = readSheetObjects_(ss, 'Departments');
  for (var d = 0; d < deptRows.length; d++) {
    var deptId = String(deptRows[d].id || '').trim();
    if (!deptId) continue;
    var deptName = String(deptRows[d].name || '').trim();
    var deptCode = String(deptRows[d].code || '').trim();
    var resolvedName = deptName || deptCode || deptId;
    deptNameById[deptId] = resolvedName;
    deptNameById[deptId.toLowerCase()] = resolvedName;
  }

  function resolveDeptLabel_(rawDeptId) {
    var key = String(rawDeptId || '').trim();
    if (!key || key.toLowerCase() === 'shared') return 'General / Both Depts';
    return deptNameById[key] || deptNameById[key.toLowerCase()] || key;
  }

  var grouped = {};
  var taskRowIndicesToMark = [];
  var taskHeaders = SHEET_SCHEMAS.Tasks;
  var taskSheet = ensureSheet_(ss, 'Tasks', taskHeaders);
  var taskLastRow = taskSheet.getLastRow();
  var idxSent = taskHeaders.indexOf('reminderSent');

  if (taskLastRow > 1) {
    var data = taskSheet.getRange(2, 1, taskLastRow - 1, taskHeaders.length).getValues();
    var idxStatus = taskHeaders.indexOf('status');
    var idxDue = taskHeaders.indexOf('dueDate');
    var idxTitle = taskHeaders.indexOf('title');
    var idxDept = taskHeaders.indexOf('departmentId');
    var idxIntensity = taskHeaders.indexOf('intensity');
    var idxEnabled = taskHeaders.indexOf('emailReminderEnabled');
    var idxEmail = taskHeaders.indexOf('reminderEmail');
    var idxDaysBefore = taskHeaders.indexOf('reminderDaysBefore');
    var idxReminderDate = taskHeaders.indexOf('reminderDate');

    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      if (row[idxStatus] === 'done') continue;
      if (String(row[idxEnabled]) !== 'true' && row[idxEnabled] !== true) continue;
      if (String(row[idxSent]) === 'true' || row[idxSent] === true) continue;

      var recipient = String(row[idxEmail] || '').trim() || defaultEmail;
      if (!recipient || recipient.indexOf('@') === -1) continue;

      var dueRaw = row[idxDue];
      if (!dueRaw) continue;
      var dueDate = new Date(dueRaw);
      if (isNaN(dueDate.getTime())) continue;
      dueDate.setHours(0, 0, 0, 0);

      var triggerDate = null;
      var reminderRaw = idxReminderDate !== -1 ? row[idxReminderDate] : '';
      if (reminderRaw) {
        var parsedReminder = new Date(reminderRaw);
        if (!isNaN(parsedReminder.getTime())) {
          parsedReminder.setHours(0, 0, 0, 0);
          triggerDate = parsedReminder;
        }
      }
      if (!triggerDate) {
        var rawDays = idxDaysBefore !== -1 ? Number(row[idxDaysBefore]) : NaN;
        var daysBefore = !isNaN(rawDays) && rawDays >= 0 ? rawDays : 3;
        triggerDate = new Date(dueDate.getTime() - daysBefore * 24 * 60 * 60 * 1000);
        triggerDate.setHours(0, 0, 0, 0);
      }

      if (today.getTime() >= triggerDate.getTime()) {
        var deptLabel = resolveDeptLabel_(row[idxDept]);
        if (!grouped[recipient]) grouped[recipient] = [];
        grouped[recipient].push(
          '- [' +
            deptLabel +
            ' | ' +
            (row[idxIntensity] || 'medium') +
            '] ' +
            row[idxTitle] +
            ' (Due: ' +
            Utilities.formatDate(dueDate, Session.getScriptTimeZone(), 'dd MMM yyyy') +
            ')'
        );
        taskRowIndicesToMark.push(i + 2);
      }
    }
  }

  // Also scan YearlyProjects for dated checklist steps with emailReminderEnabled
  var ypHeaders = SHEET_SCHEMAS.YearlyProjects;
  var ypSheet = ensureSheet_(ss, 'YearlyProjects', ypHeaders);
  var ypLastRow = ypSheet.getLastRow();
  var idxYpDept = ypHeaders.indexOf('departmentId');
  var idxYpTitle = ypHeaders.indexOf('title');
  var idxYpYear = ypHeaders.indexOf('academicYear');
  var idxYpChecklist = ypHeaders.indexOf('checklistJson');
  var updatedProjectRows = [];

  if (ypLastRow > 1 && defaultEmail && defaultEmail.indexOf('@') !== -1) {
    var ypData = ypSheet.getRange(2, 1, ypLastRow - 1, ypHeaders.length).getValues();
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
      var ypDeptLabel = resolveDeptLabel_(idxYpDept !== -1 ? ypRow[idxYpDept] : 'shared');
      for (var c = 0; c < steps.length; c++) {
        var step = steps[c];
        if (!step || step.done) continue;
        if (!step.dueDate || !step.emailReminderEnabled || step.reminderSent) continue;

        var stepDue = new Date(step.dueDate);
        if (isNaN(stepDue.getTime())) continue;
        stepDue.setHours(0, 0, 0, 0);

        var stepTrigger = new Date(stepDue.getTime() - 3 * 24 * 60 * 60 * 1000);
        stepTrigger.setHours(0, 0, 0, 0);

        if (today.getTime() >= stepTrigger.getTime()) {
          if (!grouped[defaultEmail]) grouped[defaultEmail] = [];
          grouped[defaultEmail].push(
            '- [' +
              ypDeptLabel +
              ' | Yearly Task: ' +
              (ypRow[idxYpTitle] || 'Project') +
              ' (AY ' +
              (ypRow[idxYpYear] || '') +
              ')] ' +
              step.text +
              ' (Step Due: ' +
              Utilities.formatDate(stepDue, Session.getScriptTimeZone(), 'dd MMM yyyy') +
              ')'
          );
          step.reminderSent = true;
          projectModified = true;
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
    var subject = 'HubSpace: Upcoming Reminders (' + grouped[email].length + ')';
    var body =
      'Hello,\n\nHere are your upcoming / due individual tasks and yearly task steps:\n\n' +
      grouped[email].join('\n') +
      '\n\n— HubSpace Workspace';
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
      note: grouped[email].length + ' item(s) in scheduled 7:00 AM digest',
      sentAt: new Date().toISOString(),
    });
  }

  for (var k = 0; k < taskRowIndicesToMark.length; k++) {
    taskSheet.getRange(taskRowIndicesToMark[k], idxSent + 1).setValue(true);
  }
  for (var u = 0; u < updatedProjectRows.length; u++) {
    ypSheet
      .getRange(updatedProjectRows[u].rowIndex, idxYpChecklist + 1)
      .setValue(updatedProjectRows[u].checklistJson);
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
