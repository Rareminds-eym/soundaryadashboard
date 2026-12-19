/**
* googleSheetsService.ts
* Two-way live sync service to read and write directly with Google Sheets.
*
* - Read mode: Google Visualization API (GViz) + Google Apps Script Web App
* - Write mode: Google Apps Script Web App (pushAll, createRecord, updateRecord, deleteRecord)
*/
import { initialDatabase, MODULE_DATA_KEY_MAP } from '@/data/mockData';
import { loadDatabase, saveDatabase, sanitizeDatabase, SCHEMA_VERSION } from '@/services/dataService';
export const DEFAULT_SPREADSHEET_ID = '1YvkSqmwgsboaKBmesFWmAArzWdgYgpf04DoyJOyBth8';
export const SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit?usp=sharing`;
export const WEBAPP_STORAGE_KEY = 'rareminds_google_webapp_url';
export const DEFAULT_WEBAPP_URL = 'https://script.google.com/macros/s/AKfycbzXQyoMC1eGKNj_31WGVulHBnJM5P5-SdwoB6jNPjZBVXV7EkCE8I6ESLvPRwA28EpI/exec';
export const SHEET_MAPPINGS = [
    { sheetName: 'Students', dbKey: 'students' },
    { sheetName: 'Career Profiles', dbKey: 'careerProfiles' },
    { sheetName: 'Assessment Taken', dbKey: 'assessmentAttempts' },
    { sheetName: 'SIMS Application', dbKey: 'applications' },
    { sheetName: 'Application History', dbKey: 'applicationHistory' },
    { sheetName: 'Rareminds Opportunity', dbKey: 'opportunities' },
    { sheetName: 'Market Opportunity', dbKey: 'companies' },
    { sheetName: 'Sessions', dbKey: 'sessions' },
    { sheetName: 'Attendance', dbKey: 'attendance' },
    { sheetName: 'Tasks', dbKey: 'sessionTasks' },
    { sheetName: 'Student Files', dbKey: 'studentFiles' },
    { sheetName: 'Assessment Scores', dbKey: 'assessmentScores' },
    { sheetName: 'Commitments', dbKey: 'commitments' },
    { sheetName: 'Finance', dbKey: 'finance' },
];
export function getWebAppUrl() {
    try {
        const stored = localStorage.getItem(WEBAPP_STORAGE_KEY);
        if (!stored || stored.includes('AKfycbzMEow') || stored.includes('AKfycbxdJFDx') || stored.includes('/a/macros/rareminds.in/')) {
            localStorage.setItem(WEBAPP_STORAGE_KEY, DEFAULT_WEBAPP_URL);
            return DEFAULT_WEBAPP_URL;
        }
        return stored || DEFAULT_WEBAPP_URL;
    }
    catch {
        return DEFAULT_WEBAPP_URL;
    }
}
export function setWebAppUrl(url) {
    try {
        if (url.trim()) {
            localStorage.setItem(WEBAPP_STORAGE_KEY, url.trim());
        }
        else {
            localStorage.removeItem(WEBAPP_STORAGE_KEY);
        }
    }
    catch { }
}
/**
 * Fetch rows from an individual Google Sheet tab using GViz API
 */
export async function fetchSheetRows(sheetName, spreadsheetId = DEFAULT_SPREADSHEET_ID) {
    try {
        const url = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:json&headers=1&sheet=${encodeURIComponent(sheetName)}`;
        const res = await fetch(url);
        if (!res.ok)
            return null;
        const text = await res.text();
        const start = text.indexOf('{');
        const end = text.lastIndexOf('}');
        if (start === -1 || end === -1)
            return null;
        const json = JSON.parse(text.slice(start, end + 1));
        if (!json.table || !Array.isArray(json.table.rows) || json.table.rows.length === 0) {
            return [];
        }
        const cols = (json.table.cols || []).map((c, i) => {
            const label = c?.label ? String(c.label).trim() : '';
            return label || c?.id || `Col_${i}`;
        });
        const rows = json.table.rows.map((r) => {
            const rowObj = {};
            cols.forEach((col, idx) => {
                const cell = r.c ? r.c[idx] : null;
                let val = null;
                if (cell) {
                    if (cell.v !== undefined && cell.v !== null) {
                        val = cell.v;
                    }
                    else if (cell.f !== undefined && cell.f !== null) {
                        val = cell.f;
                    }
                }
                if (typeof val === 'string' && val.startsWith('Date(') && cell?.f) {
                    val = cell.f;
                }
                rowObj[col] = val;
            });
            return rowObj;
        });
        return rows.filter((row) => Object.values(row).some(v => v !== null && v !== undefined && String(v).trim() !== ''));
    }
    catch (err) {
        console.error(`[GoogleSheets] Error parsing sheet "${sheetName}":`, err);
        return null;
    }
}
/**
 * Fetch all available sheets and update local application database
 */
export async function syncAllFromGoogleSheets(spreadsheetId = DEFAULT_SPREADSHEET_ID) {
    const webAppUrl = getWebAppUrl();
    // If Web App URL is configured, try reading all sheets via Web App API first
    if (webAppUrl) {
        try {
            const res = await fetch(`${webAppUrl}?action=readAll`);
            if (res.ok) {
                const payload = await res.json();
                if (payload.success && payload.data) {
                    const currentDb = loadDatabase();
                    const newDb = { ...currentDb };
                    const results = [];
                    let totalSyncedRows = 0;
                    SHEET_MAPPINGS.forEach(({ sheetName, dbKey }) => {
                        const rows = payload.data[sheetName];
                        if (Array.isArray(rows) && rows.length > 0) {
                            if (dbKey === 'studentFiles') {
                                const fileMap = new Map();
                                (initialDatabase.studentFiles || []).forEach((f) => {
                                    if (f['File ID'])
                                        fileMap.set(f['File ID'], f);
                                });
                                (currentDb.studentFiles || []).forEach((f) => {
                                    if (f['File ID'])
                                        fileMap.set(f['File ID'], f);
                                });
                                rows.forEach((r) => {
                                    if (r['File ID'])
                                        fileMap.set(r['File ID'], r);
                                });
                                newDb[dbKey] = Array.from(fileMap.values());
                            }
                            else if (dbKey === 'applications') {
                                // Treat live Google Sheet as the source of truth for SIMS Applications
                                newDb[dbKey] = rows;
                            }
                            else if (dbKey === 'students') {
                                const studentMap = new Map();
                                (initialDatabase.students || []).forEach((s) => {
                                    if (s['Student ID'])
                                        studentMap.set(s['Student ID'], s);
                                });
                                (currentDb.students || []).forEach((s) => {
                                    if (s['Student ID'])
                                        studentMap.set(s['Student ID'], s);
                                });
                                rows.forEach((r) => {
                                    if (r['Student ID'])
                                        studentMap.set(r['Student ID'], r);
                                });
                                newDb[dbKey] = Array.from(studentMap.values());
                            }
                            else {
                                newDb[dbKey] = rows;
                            }
                            totalSyncedRows += rows.length;
                            results.push({ sheetName, dbKey: String(dbKey), count: rows.length, status: 'synced' });
                        }
                        else {
                            results.push({ sheetName, dbKey: String(dbKey), count: 0, status: 'empty' });
                        }
                    });
                    if (totalSyncedRows > 0) {
                        const cleanDb = sanitizeDatabase(newDb);
                        saveDatabase(cleanDb);
                        localStorage.setItem('rareminds_last_gsheet_sync', new Date().toISOString());
                        return {
                            success: true,
                            totalSyncedRows,
                            results,
                            updatedDb: cleanDb,
                            message: `Successfully synced ${totalSyncedRows} records from Google Sheets Web App!`,
                        };
                    }
                }
            }
        }
        catch (err) {
            console.warn('[GoogleSheets] Web App readAll failed, falling back to GViz:', err);
        }
    }
    // Fallback to GViz endpoint
    const currentDb = loadDatabase();
    const newDb = { ...currentDb };
    const results = [];
    let totalSyncedRows = 0;
    let anySheetSynced = false;
    for (const { sheetName, dbKey } of SHEET_MAPPINGS) {
        const rows = await fetchSheetRows(sheetName, spreadsheetId);
        if (rows && rows.length > 0) {
            if (dbKey === 'studentFiles') {
                const fileMap = new Map();
                (initialDatabase.studentFiles || []).forEach((f) => {
                    if (f['File ID'])
                        fileMap.set(f['File ID'], f);
                });
                (currentDb.studentFiles || []).forEach((f) => {
                    if (f['File ID'])
                        fileMap.set(f['File ID'], f);
                });
                rows.forEach((r) => {
                    if (r['File ID'])
                        fileMap.set(r['File ID'], r);
                });
                newDb[dbKey] = Array.from(fileMap.values());
            }
            else if (dbKey === 'students') {
                const studentMap = new Map();
                (initialDatabase.students || []).forEach((s) => {
                    if (s['Student ID'])
                        studentMap.set(s['Student ID'], s);
                });
                (currentDb.students || []).forEach((s) => {
                    if (s['Student ID'])
                        studentMap.set(s['Student ID'], s);
                });
                rows.forEach((r) => {
                    if (r['Student ID'])
                        studentMap.set(r['Student ID'], r);
                });
                newDb[dbKey] = Array.from(studentMap.values());
            }
            else if (dbKey === 'applications') {
                // Treat live Google Sheet as the source of truth for SIMS Applications
                newDb[dbKey] = rows;
            }
            else {
                newDb[dbKey] = rows;
            }
            totalSyncedRows += rows.length;
            anySheetSynced = true;
            results.push({ sheetName, dbKey: String(dbKey), count: rows.length, status: 'synced' });
        }
        else if (rows && rows.length === 0) {
            results.push({ sheetName, dbKey: String(dbKey), count: 0, status: 'empty' });
        }
        else {
            results.push({ sheetName, dbKey: String(dbKey), count: 0, status: 'failed' });
        }
    }
    if (anySheetSynced) {
        const cleanDb = sanitizeDatabase(newDb);
        saveDatabase(cleanDb);
        localStorage.setItem('rareminds_last_gsheet_sync', new Date().toISOString());
        return {
            success: true,
            totalSyncedRows,
            results,
            updatedDb: cleanDb,
            message: `Successfully synced ${totalSyncedRows} records from Google Sheets!`,
        };
    }
    const allEmpty = results.every(r => r.status === 'empty');
    return {
        success: false,
        totalSyncedRows: 0,
        results,
        message: allEmpty
            ? 'Connected to Google Sheet, but all tabs are empty. Click "Push All Data to Google Sheet" below to populate all tabs.'
            : 'Could not pull data from Google Sheet. Please verify sheet permissions.',
    };
}
// ── Two-Way Write Operations (Portal -> Google Sheet) ─────────────────────────
let writeQueue = Promise.resolve();
let lastLocalWriteAt = 0;
let pendingWritesCount = 0;

function sendPostToWebApp(payload) {
    const url = getWebAppUrl();
    if (!url)
        return Promise.resolve(false);
    lastLocalWriteAt = Date.now();
    pendingWritesCount++;
    const task = writeQueue.then(async () => {
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                console.warn('[GoogleSheets] Write HTTP error:', res.status);
                return false;
            }
            const json = await res.json().catch(() => null);
            if (json && json.success === false) {
                console.warn('[GoogleSheets] Write rejected by Apps Script:', json.error || json);
                return false;
            }
            lastLocalWriteAt = Date.now();
            return true;
        }
        catch (err) {
            console.warn('[GoogleSheets] Write sync error:', err);
            return false;
        }
        finally {
            pendingWritesCount = Math.max(0, pendingWritesCount - 1);
        }
    });
    writeQueue = task.catch(() => false);
    return task;
}
const GSYNC_VERSION_KEY = 'rareminds_gsheet_synced_version';
let autoSyncInProgress = false;

/**
 * Ensure every record shares the union of all keys (so Apps Script writeSheet keeps all columns)
 */
function normalizeRecordsForSheet(records) {
    if (!Array.isArray(records) || records.length === 0)
        return records;
    const allKeys = [];
    const seen = new Set();
    records.forEach(r => {
        if (r && typeof r === 'object') {
            Object.keys(r).forEach(k => {
                if (!seen.has(k)) {
                    seen.add(k);
                    allKeys.push(k);
                }
            });
        }
    });
    return records.map(r => {
        const out = {};
        allKeys.forEach(k => {
            out[k] = r && r[k] !== undefined ? r[k] : null;
        });
        return out;
    });
}

/**
 * Push the entire portal database into the Google Sheet, one module/tab at a time
 * so each request stays well within Google Apps Script payload & execution limits.
 */
export async function pushAllPortalDataToGoogleSheet() {
    const url = getWebAppUrl();
    if (!url) {
        return {
            success: false,
            message: 'Please paste your Google Apps Script Web App URL first to enable two-way push synchronization.',
        };
    }
    const db = loadDatabase();
    const moduleKeys = Object.keys(db).filter(k => Array.isArray(db[k]) && db[k].length > 0);
    let pushedCount = 0;
    for (const key of moduleKeys) {
        const normalized = normalizeRecordsForSheet(db[key]);
        const ok = await sendPostToWebApp({
            action: 'pushAll',
            data: { [key]: normalized },
        });
        if (!ok) {
            return {
                success: false,
                message: `Failed while pushing "${key}" (${pushedCount}/${moduleKeys.length} modules synced). Check Web App permissions.`,
            };
        }
        pushedCount++;
    }
    try {
        localStorage.setItem(GSYNC_VERSION_KEY, SCHEMA_VERSION);
        localStorage.setItem('rareminds_last_gsheet_sync', new Date().toISOString());
    }
    catch { }
    return {
        success: true,
        message: `Successfully pushed and populated all ${pushedCount} modules into your Google Sheet!`,
    };
}

/**
 * Automatically pull latest data from Google Sheets (Google Sheet = source of truth).
 * Skips if a local write happened recently or while the pull was in flight.
 */
export async function autoPullFromGoogleSheets() {
    if (autoSyncInProgress || pendingWritesCount > 0)
        return null;
    if (Date.now() - lastLocalWriteAt < 8000)
        return null;
    const writeSnapshot = lastLocalWriteAt;
    try {
        autoSyncInProgress = true;
        const res = await syncAllFromGoogleSheets();
        if (pendingWritesCount > 0 || lastLocalWriteAt !== writeSnapshot)
            return null;
        return res?.success && res?.updatedDb ? res.updatedDb : null;
    }
    catch {
        return null;
    }
    finally {
        autoSyncInProgress = false;
    }
}
/**
 * Sync single record creation to Google Sheet (falls back to full tab pushAll if single-row fails)
 */
export function syncRecordCreationToGoogleSheet(module, record, recordsOverride) {
    sendPostToWebApp({ action: 'createRecord', module, record }).then(ok => {
        if (!ok && Array.isArray(recordsOverride)) {
            syncBulkImportToGoogleSheet(module, recordsOverride);
        }
    }).catch(() => { });
}
/**
 * Sync single record update to Google Sheet (falls back to full tab pushAll if single-row fails)
 */
export function syncRecordUpdateToGoogleSheet(module, primaryId, primaryValue, updates, recordsOverride) {
    sendPostToWebApp({ action: 'updateRecord', module, primaryId, primaryValue, updates }).then(ok => {
        if (!ok && Array.isArray(recordsOverride)) {
            syncBulkImportToGoogleSheet(module, recordsOverride);
        }
    }).catch(() => { });
}
/**
 * Sync record deletion to Google Sheet (falls back to full tab pushAll if single-row fails)
 */
export function syncRecordDeletionToGoogleSheet(module, primaryId, primaryValue, recordsOverride) {
    sendPostToWebApp({ action: 'deleteRecord', module, primaryId, primaryValue }).then(ok => {
        if (!ok && Array.isArray(recordsOverride)) {
            syncBulkImportToGoogleSheet(module, recordsOverride);
        }
    }).catch(() => { });
}
/**
 * Sync bulk import to Google Sheet by pushing the updated module tab
 */
export function syncBulkImportToGoogleSheet(module, recordsOverride) {
    const dbKey = MODULE_DATA_KEY_MAP[module] || module;
    const list = Array.isArray(recordsOverride) && recordsOverride.length > 0
        ? recordsOverride
        : loadDatabase()[dbKey];
    if (!Array.isArray(list))
        return;
    const normalized = normalizeRecordsForSheet(list);
    sendPostToWebApp({ action: 'pushAll', data: { [dbKey]: normalized } }).catch(() => { });
}
