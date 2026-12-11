/**
 * ==============================================================================
 * Google Apps Script: Standalone Web App EXCLUSIVELY for GoogleSheet_UI_auditor
 * ==============================================================================
 *
 * IMPORTANT: Deploy this script in its own dedicated standalone Apps Script
 * project (separate from short-automation) so both systems stay completely
 * decoupled.
 *
 * Capabilities:
 * 1. doGet: Reads columns A through J (?id=<SPREADSHEET_ID>&gid=<TAB_GID>)
 *    - Automatically maps columns: ID, expression, script, SCRIPT_CHANGED,
 *      script_ready, script_date, video_ready, video_date, short_description (Col I),
 *      and short_title (Col J).
 *    - Guarantees Column I ("short_description") and Column J ("short_title")
 *      headers exist on Row 1.
 *    - Formats dates as DD/MM/YY (e.g. "31/01/26").
 *
 * 2. doPost: Explicit in-place row updates by ID (no legacy fallbacks):
 *    - action: "update_script"      -> Updates Col D (SCRIPT_CHANGED), Col E (script_ready), Col F (script_date).
 *    - action: "update_description" -> Updates Col I (short_description).
 *    - action: "update_title"       -> Updates Col J (short_title, non-empty required).
 *    - action: "update_launch"      -> Updates Col G (video_ready), Col H (video_date), and optionally Col E/F.
 *    - action: "batch_update"       -> Bulk updates rows by ID.
 *
 * ==============================================================================
 */

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};

    // 1. Resolve spreadsheet by ID
    var targetId = params.id || params.spreadsheet_id || params.sheet_id;
    var ss;
    if (targetId && String(targetId).trim()) {
      ss = SpreadsheetApp.openById(String(targetId).trim());
    } else {
      ss = SpreadsheetApp.getActiveSpreadsheet();
    }

    if (!ss) {
      return createJsonResponse({ status: "error", message: "Spreadsheet not found" }, 404);
    }

    // 2. Resolve sheet tab by gid or name
    var sheet = resolveSheetTab(ss, params);
    if (!sheet) {
      return createJsonResponse({ status: "error", message: "Sheet tab not found" }, 404);
    }

    // 3. Ensure Column I and Column J headers exist
    ensureAuditorHeaders(sheet);

    // 4. Read sheet data
    var data = sheet.getDataRange().getValues();
    if (!data || data.length < 2) {
      return createJsonResponse({
        status: "success",
        spreadsheet_name: ss.getName(),
        sheet_name: sheet.getName(),
        count: 0,
        data: []
      });
    }

    // 5. Header row (Row 1)
    var headers = data[0].map(function(h) { return String(h || "").trim(); });
    var colMap = resolveColumnIndexes(headers);

    // 6. Map rows to structured JSON records
    var records = [];
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      var idVal = String(row[colMap.id] || "").trim();
      if (!idVal) continue;

      var record = {
        ID: idVal,
        row_number: r + 1,
        expression: colMap.expression !== -1 ? String(row[colMap.expression] || "").trim() : "",
        script: colMap.script !== -1 ? String(row[colMap.script] || "").trim() : "",
        SCRIPT_CHANGED: colMap.script_changed !== -1 ? String(row[colMap.script_changed] || "").trim() : "",
        script_ready: colMap.script_ready !== -1 ? Boolean(row[colMap.script_ready]) : false,
        script_date: colMap.script_date !== -1 ? formatCellDate(row[colMap.script_date]) : "",
        video_ready: colMap.video_ready !== -1 ? Boolean(row[colMap.video_ready]) : false,
        video_date: colMap.video_date !== -1 ? formatCellDate(row[colMap.video_date]) : "",
        short_description: colMap.short_description !== -1 ? String(row[colMap.short_description] || "").trim() : "",
        short_title: colMap.short_title !== -1 ? String(row[colMap.short_title] || "").trim() : "",
        youtube_video_id: (colMap.youtube_video_id < row.length) ? String(row[colMap.youtube_video_id] || "").trim() : "",
        youtube_url: (colMap.youtube_url < row.length) ? String(row[colMap.youtube_url] || "").trim() : "",
        variant: (colMap.variant < row.length) ? String(row[colMap.variant] || "").trim() : "",
        scheduled_publish_at: (colMap.scheduled_publish_at < row.length) ? String(row[colMap.scheduled_publish_at] || "").trim() : ""
      };

      records.push(record);
    }

    return createJsonResponse({
      status: "success",
      spreadsheet_name: ss.getName(),
      sheet_name: sheet.getName(),
      count: records.length,
      data: records
    });

  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString(), stack: err.stack }, 500);
  }
}

function doPost(e) {
  try {
    var payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        return createJsonResponse({ status: "error", message: "Invalid JSON: " + parseErr.toString() }, 400);
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    // 1. Resolve spreadsheet by ID
    var targetId = payload.spreadsheet_id || payload.id || (e && e.parameter ? (e.parameter.id || e.parameter.spreadsheet_id) : null);
    var ss;
    if (targetId && String(targetId).trim()) {
      ss = SpreadsheetApp.openById(String(targetId).trim());
    } else {
      ss = SpreadsheetApp.getActiveSpreadsheet();
    }

    if (!ss) {
      return createJsonResponse({ status: "error", message: "Spreadsheet not found" }, 404);
    }

    // 2. Resolve sheet tab by gid or name
    var sheet = resolveSheetTab(ss, payload, e && e.parameter ? e.parameter : null);
    if (!sheet) {
      return createJsonResponse({ status: "error", message: "Sheet tab not found" }, 404);
    }

    // 3. Ensure Column I and Column J headers exist
    ensureAuditorHeaders(sheet);

    var action = String(payload.action || "").trim();
    var actionResult;

    if (action === "update_script") {
      actionResult = handleUpdateScript(sheet, payload);
    } else if (action === "update_description") {
      actionResult = handleUpdateDescription(sheet, payload);
    } else if (action === "update_title") {
      actionResult = handleUpdateTitle(sheet, payload);
    } else if (action === "update_launch") {
      actionResult = handleUpdateLaunch(sheet, payload);
    } else if (action === "update_youtube_meta") {
      actionResult = handleUpdateYouTubeMeta(sheet, payload);
    } else if (action === "batch_update") {
      actionResult = handleBatchUpdate(sheet, payload);
    } else {
      return createJsonResponse({
        status: "error",
        message: "Unsupported action: " + (action || "(missing)")
      }, 400);
    }

    // Flush pending changes to ensure immediate persistence
    SpreadsheetApp.flush();
    Utilities.sleep(250);

    return createJsonResponse(actionResult);

  } catch (err) {
    return createJsonResponse({ status: "error", message: err.toString(), stack: err.stack }, 500);
  }
}

/**
 * Resolves the sheet tab by gid, tab/sheet name, or active/first sheet.
 */
function resolveSheetTab(ss, params1, params2) {
  var p = params1 || {};
  var p2 = params2 || {};
  var targetGid = p.gid || p2.gid;
  var tabName = p.sheet || p.tab || p2.sheet || p2.tab;

  if (targetGid !== undefined && targetGid !== null && String(targetGid).trim() !== "") {
    var allSheets = ss.getSheets();
    for (var s = 0; s < allSheets.length; s++) {
      if (String(allSheets[s].getSheetId()) === String(targetGid).trim()) {
        return allSheets[s];
      }
    }
  }

  if (tabName && String(tabName).trim()) {
    var namedSheet = ss.getSheetByName(String(tabName).trim());
    if (namedSheet) return namedSheet;
  }

  return ss.getActiveSheet() || ss.getSheets()[0];
}

/**
 * Finds the 1-based Google Sheets row index matching targetId (case-insensitive), or -1.
 */
function findRowIndexById(data, colMap, targetId) {
  var targetIdUpper = String(targetId || "").trim().toUpperCase();
  for (var r = 1; r < data.length; r++) {
    var cellId = String(data[r][colMap.id] || "").trim().toUpperCase();
    if (cellId === targetIdUpper) {
      return r + 1;
    }
  }
  return -1;
}

/**
 * Updates Column D (SCRIPT_CHANGED), Column E (script_ready), and Column F (script_date)
 * in place for a single row identified by ID.
 */
function handleUpdateScript(sheet, payload) {
  var targetId = String(payload.script_id || payload.ID || payload.id || "").trim();
  if (!targetId) {
    return { status: "error", message: "Missing target ID in request payload" };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: "error", message: "Sheet contains no data rows" };
  }

  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);
  var rowIndex = findRowIndexById(data, colMap, targetId);

  if (rowIndex === -1) {
    return { status: "error", message: "ID '" + targetId + "' not found in sheet: " + sheet.getName() };
  }

  var updatedFields = [];

  // 1. Update Column D: SCRIPT_CHANGED
  if (payload.SCRIPT_CHANGED !== undefined || payload.script_changed !== undefined || payload.new_script !== undefined) {
    var newScript = String(
      payload.SCRIPT_CHANGED !== undefined ? payload.SCRIPT_CHANGED :
      (payload.script_changed !== undefined ? payload.script_changed : payload.new_script)
    );
    sheet.getRange(rowIndex, colMap.script_changed + 1).setValue(newScript);
    updatedFields.push("SCRIPT_CHANGED");
  }

  // 2. Update Column E: script_ready (Boolean Checkbox)
  if (payload.script_ready !== undefined) {
    var isReady = Boolean(
      payload.script_ready === true ||
      payload.script_ready === "true" ||
      payload.script_ready === 1 ||
      payload.script_ready === "1"
    );
    sheet.getRange(rowIndex, colMap.script_ready + 1).setValue(isReady);
    updatedFields.push("script_ready");
  }

  // 3. Update Column F: script_date (force plain text so DD/MM/YY is never flipped by sheet locale)
  if (payload.script_date !== undefined) {
    var scriptDate = String(payload.script_date || "").trim();
    sheet.getRange(rowIndex, colMap.script_date + 1).setNumberFormat("@").setValue(scriptDate);
    updatedFields.push("script_date");
  }

  return {
    status: "success",
    message: "Row " + rowIndex + " updated successfully for ID " + targetId,
    id: targetId,
    sheet_name: sheet.getName(),
    row_number: rowIndex,
    updated_fields: updatedFields
  };
}

/**
 * Updates Column I (short_description) in place for a single row identified by ID.
 */
function handleUpdateDescription(sheet, payload) {
  var targetId = String(payload.script_id || payload.ID || payload.id || "").trim();
  if (!targetId) {
    return { status: "error", message: "Missing target ID in request payload" };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: "error", message: "Sheet contains no data rows" };
  }

  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);
  var rowIndex = findRowIndexById(data, colMap, targetId);

  if (rowIndex === -1) {
    return { status: "error", message: "ID '" + targetId + "' not found in sheet: " + sheet.getName() };
  }

  var description = String(
    payload.short_description !== undefined ? payload.short_description :
    (payload.description !== undefined ? payload.description : "")
  ).trim();

  sheet.getRange(rowIndex, colMap.short_description + 1).setValue(description);

  return {
    status: "success",
    message: "Description updated successfully for ID " + targetId,
    id: targetId,
    sheet_name: sheet.getName(),
    row_number: rowIndex,
    short_description: description,
    updated_fields: ["short_description"]
  };
}

/**
 * Updates Column J (short_title) in place for a single row identified by ID.
 * Rejects empty/whitespace-only titles.
 */
function handleUpdateTitle(sheet, payload) {
  var targetId = String(payload.script_id || payload.ID || payload.id || "").trim();
  if (!targetId) {
    return { status: "error", message: "Missing target ID in request payload" };
  }

  var title = String(
    payload.short_title !== undefined ? payload.short_title :
    (payload.title !== undefined ? payload.title : "")
  ).trim();
  if (!title) {
    return { status: "error", message: "Short title cannot be empty" };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: "error", message: "Sheet contains no data rows" };
  }

  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);
  var rowIndex = findRowIndexById(data, colMap, targetId);

  if (rowIndex === -1) {
    return { status: "error", message: "ID '" + targetId + "' not found in sheet: " + sheet.getName() };
  }

  sheet.getRange(rowIndex, colMap.short_title + 1).setValue(title);

  return {
    status: "success",
    message: "Title updated successfully for ID " + targetId,
    id: targetId,
    sheet_name: sheet.getName(),
    row_number: rowIndex,
    short_title: title,
    updated_fields: ["short_title"]
  };
}

/**
 * Updates Column G (video_ready), Column H (video_date), and optionally Column E/F
 * for Launch Calendar synchronization.
 */
function handleUpdateLaunch(sheet, payload) {
  var targetId = String(payload.script_id || payload.ID || payload.id || "").trim();
  if (!targetId) {
    return { status: "error", message: "Missing target ID in request payload" };
  }

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: "error", message: "Sheet contains no data rows" };
  }

  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);
  var rowIndex = findRowIndexById(data, colMap, targetId);

  if (rowIndex === -1) {
    return { status: "error", message: "ID '" + targetId + "' not found in sheet: " + sheet.getName() };
  }

  var updatedFields = [];

  if (payload.script_ready !== undefined) {
    var sReady = Boolean(
      payload.script_ready === true ||
      payload.script_ready === "true" ||
      payload.script_ready === 1 ||
      payload.script_ready === "1"
    );
    sheet.getRange(rowIndex, colMap.script_ready + 1).setValue(sReady);
    updatedFields.push("script_ready");
  }

  if (payload.script_date !== undefined) {
    sheet.getRange(rowIndex, colMap.script_date + 1).setNumberFormat("@").setValue(String(payload.script_date || "").trim());
    updatedFields.push("script_date");
  }

  if (payload.video_ready !== undefined) {
    var vReady = Boolean(
      payload.video_ready === true ||
      payload.video_ready === "true" ||
      payload.video_ready === 1 ||
      payload.video_ready === "1"
    );
    sheet.getRange(rowIndex, colMap.video_ready + 1).setValue(vReady);
    updatedFields.push("video_ready");
  }

  if (payload.video_date !== undefined) {
    sheet.getRange(rowIndex, colMap.video_date + 1).setNumberFormat("@").setValue(String(payload.video_date || "").trim());
    updatedFields.push("video_date");
  }

  return {
    status: "success",
    message: "Launch fields updated successfully for ID " + targetId,
    id: targetId,
    sheet_name: sheet.getName(),
    row_number: rowIndex,
    updated_fields: updatedFields
  };
}

/**
 * Updates Columns K-N (youtube_video_id, youtube_url, variant, scheduled_publish_at)
 * in place on Google Sheets when uploading/confirming a YouTube Short for LingoVerse export.
 */
function handleUpdateYouTubeMeta(sheet, payload) {
  var targetId = String(payload.script_id || payload.ID || payload.id || "").trim();
  if (!targetId) {
    return { status: "error", message: "Missing target ID in request payload" };
  }

  ensureLingoVerseHeaders(sheet);

  var data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: "error", message: "Sheet contains no data rows" };
  }

  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);
  var rowIndex = findRowIndexById(data, colMap, targetId);

  if (rowIndex === -1) {
    return { status: "error", message: "ID '" + targetId + "' not found in sheet: " + sheet.getName() };
  }

  var updatedFields = [];

  if (payload.youtube_video_id !== undefined) {
    sheet.getRange(rowIndex, colMap.youtube_video_id + 1).setNumberFormat("@").setValue(String(payload.youtube_video_id || "").trim());
    updatedFields.push("youtube_video_id");
  }
  if (payload.youtube_url !== undefined) {
    sheet.getRange(rowIndex, colMap.youtube_url + 1).setValue(String(payload.youtube_url || "").trim());
    updatedFields.push("youtube_url");
  }
  if (payload.variant !== undefined) {
    sheet.getRange(rowIndex, colMap.variant + 1).setNumberFormat("@").setValue(String(payload.variant || "").trim());
    updatedFields.push("variant");
  }
  if (payload.scheduled_publish_at !== undefined) {
    sheet.getRange(rowIndex, colMap.scheduled_publish_at + 1).setNumberFormat("@").setValue(String(payload.scheduled_publish_at || "").trim());
    updatedFields.push("scheduled_publish_at");
  }

  return {
    status: "success",
    message: "YouTube metadata updated successfully for ID " + targetId,
    id: targetId,
    sheet_name: sheet.getName(),
    row_number: rowIndex,
    updated_fields: updatedFields
  };
}

/**
 * Explicit bulk row update handler for batch_update_ready_items.
 */
function handleBatchUpdate(sheet, payload) {
  var rows = Array.isArray(payload.rows) ? payload.rows : [];
  if (rows.length === 0) {
    return { status: "success", message: "No rows provided", count: 0, updated_count: 0 };
  }

  var data = sheet.getDataRange().getValues();
  var headers = data[0].map(function(h) { return String(h || "").trim(); });
  var colMap = resolveColumnIndexes(headers);

  var idToRowMap = {};
  for (var r = 1; r < data.length; r++) {
    var idVal = String(data[r][colMap.id] || "").trim().toUpperCase();
    if (idVal) idToRowMap[idVal] = r + 1;
  }

  var updatedCount = 0;
  for (var i = 0; i < rows.length; i++) {
    var item = rows[i];
    var rowId = String(item.ID || item.id || "").trim().toUpperCase();
    if (!rowId || !idToRowMap[rowId]) continue;

    var targetRow = idToRowMap[rowId];
    if (item.SCRIPT_CHANGED !== undefined) sheet.getRange(targetRow, colMap.script_changed + 1).setValue(item.SCRIPT_CHANGED);
    if (item.script_ready !== undefined) sheet.getRange(targetRow, colMap.script_ready + 1).setValue(Boolean(item.script_ready));
    if (item.script_date !== undefined) sheet.getRange(targetRow, colMap.script_date + 1).setNumberFormat("@").setValue(String(item.script_date));
    if (item.video_ready !== undefined) sheet.getRange(targetRow, colMap.video_ready + 1).setValue(Boolean(item.video_ready));
    if (item.video_date !== undefined) sheet.getRange(targetRow, colMap.video_date + 1).setNumberFormat("@").setValue(String(item.video_date));
    if (item.short_description !== undefined) sheet.getRange(targetRow, colMap.short_description + 1).setValue(String(item.short_description));
    if (item.short_title !== undefined && String(item.short_title).trim() !== "") {
      sheet.getRange(targetRow, colMap.short_title + 1).setValue(String(item.short_title).trim());
    }
    updatedCount++;
  }

  return { status: "success", updated_count: updatedCount, total: rows.length };
}

/**
 * Resolves column indexes from header row or falls back to column letters A through J.
 */
function resolveColumnIndexes(headers) {
  var map = {
    id: 0,                   // Col A (0)
    expression: 1,           // Col B (1)
    script: 2,               // Col C (2)
    script_changed: 3,       // Col D (3)
    script_ready: 4,         // Col E (4)
    script_date: 5,          // Col F (5)
    video_ready: 6,          // Col G (6)
    video_date: 7,           // Col H (7)
    short_description: 8,    // Col I (8)
    short_title: 9,          // Col J (9)
    youtube_video_id: 10,    // Col K (10)
    youtube_url: 11,         // Col L (11)
    variant: 12,             // Col M (12)
    scheduled_publish_at: 13 // Col N (13)
  };

  for (var i = 0; i < headers.length; i++) {
    var h = headers[i].toUpperCase().replace(/[\s_-]+/g, "_");
    if (h === "ID") map.id = i;
    else if (h === "EXPRESSION" || h === "TOPIC" || h === "SUBJECT") map.expression = i;
    else if (h === "SCRIPT") map.script = i;
    else if (h === "SCRIPT_CHANGED" || h === "NEW_SCRIPT" || h === "CORRECTED_SCRIPT") map.script_changed = i;
    else if (h === "SCRIPT_READY" || h === "READY_SCRIPT") map.script_ready = i;
    else if (h === "SCRIPT_DATE") map.script_date = i;
    else if (h === "VIDEO_READY" || h === "READY_VIDEO") map.video_ready = i;
    else if (h === "VIDEO_DATE") map.video_date = i;
    else if (h === "SHORT_DESCRIPTION" || h === "DESCRIPTION" || h === "SEO_DESCRIPTION") map.short_description = i;
    else if (h === "SHORT_TITLE" || h === "TITLE" || h === "VIDEO_TITLE" || h === "SEO_TITLE") map.short_title = i;
    else if (h === "YOUTUBE_VIDEO_ID" || h === "PROVIDER_VIDEO_ID") map.youtube_video_id = i;
    else if (h === "YOUTUBE_URL" || h === "SHORTS_URL") map.youtube_url = i;
    else if (h === "VARIANT" || h === "ACCENT_VARIANT") map.variant = i;
    else if (h === "SCHEDULED_PUBLISH_AT" || h === "PUBLISH_AT") map.scheduled_publish_at = i;
  }

  return map;
}

/**
 * Ensures Column I ("short_description") and Column J ("short_title") exist on Row 1.
 */
function ensureAuditorHeaders(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 10);
  var headerRange = sheet.getRange(1, 1, 1, lastCol);
  var headers = headerRange.getValues()[0];

  if (!headers[8] || String(headers[8]).trim() === "") {
    sheet.getRange(1, 9).setValue("short_description");
  }
  if (!headers[9] || String(headers[9]).trim() === "") {
    sheet.getRange(1, 10).setValue("short_title");
  }
}

/**
 * Ensures Columns K-N headers exist when persisting YouTube / LingoVerse metadata.
 */
function ensureLingoVerseHeaders(sheet) {
  var lastCol = Math.max(sheet.getLastColumn(), 14);
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];

  if (!headers[10] || String(headers[10]).trim() === "") {
    sheet.getRange(1, 11).setValue("youtube_video_id");
  }
  if (!headers[11] || String(headers[11]).trim() === "") {
    sheet.getRange(1, 12).setValue("youtube_url");
  }
  if (!headers[12] || String(headers[12]).trim() === "") {
    sheet.getRange(1, 13).setValue("variant");
  }
  if (!headers[13] || String(headers[13]).trim() === "") {
    sheet.getRange(1, 14).setValue("scheduled_publish_at");
  }
}

/**
 * Formats a Date object or cell value into DD/MM/YY string (e.g. "31/01/26").
 */
function formatCellDate(val) {
  if (!val) return "";
  if (val instanceof Date) {
    var day = ("0" + val.getDate()).slice(-2);
    var month = ("0" + (val.getMonth() + 1)).slice(-2);
    var year = String(val.getFullYear()).slice(-2);
    return day + "/" + month + "/" + year;
  }
  var s = String(val).trim();
  var match = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (match) {
    var d = ("0" + match[1]).slice(-2);
    var m = ("0" + match[2]).slice(-2);
    var y = match[3].slice(-2);
    return d + "/" + m + "/" + y;
  }
  return s;
}

function createJsonResponse(dataObject, statusCode) {
  var code = statusCode || 200;
  var output = ContentService.createTextOutput(JSON.stringify(dataObject, null, 2));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
