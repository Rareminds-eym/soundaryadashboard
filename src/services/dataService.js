/**
 * dataService.ts
 * Abstraction layer for all data operations.
 * Currently: localStorage-backed in-memory store.
 * Future: swap to Supabase by setting VITE_USE_SUPABASE=true
 */
import { initialDatabase, MODULE_DATA_KEY_MAP } from '@/data/mockData';
import { assertPermission, AuthForbiddenError } from '@/services/authService';
import { syncRecordCreationToGoogleSheet, syncRecordUpdateToGoogleSheet, syncRecordDeletionToGoogleSheet, syncBulkImportToGoogleSheet, } from '@/services/googleSheetsService';
export { AuthForbiddenError };
// ─── Storage Keys & Schema Version ──────────────────────────────────────────
export const SCHEMA_VERSION = 'v2026.12.22_students_sync_v87';
const VERSION_STORAGE_KEY = 'rareminds_portal_schema_version';
const STORAGE_KEY = 'rareminds_portal_real_db_v87';
let memoryDb = null;
// ─── Stream Normalizer Helper ───────────────────────────────────────────────
export function normalizeStreamName(stream, programme, spec) {
    const s = String(stream || '').trim().toUpperCase();
    const sp = String(spec || '').trim().toUpperCase();
    const prog = String(programme || '').trim().toUpperCase();
    if (prog === 'MCA' ||
        s.includes('MCA') ||
        s.startsWith('B1') ||
        s.startsWith('B2') ||
        s.startsWith('B3') ||
        sp.includes('MCA') ||
        sp.includes('CLOUD') ||
        sp.includes('STACK') ||
        sp.includes('TECH')) {
        return 'MCA';
    }
    if (s === 'HR' ||
        s.includes('HR') ||
        s.includes('HUMAN') ||
        s.startsWith('A3') ||
        sp.includes('HR') ||
        sp.includes('HUMAN')) {
        return 'HR';
    }
    if (s === 'BUSINESS ANALYST' ||
        s.includes('ANALYST') ||
        s.includes('ANALYTICS') ||
        s.includes('LOGISTICS') ||
        s.includes('OPS') ||
        s.startsWith('A4') ||
        sp.includes('ANALYST') ||
        sp.includes('ANALYTICS') ||
        sp.includes('OPERATIONS')) {
        return 'Business Analyst';
    }
    if (s === 'MARKETING' ||
        s.includes('MARKET') ||
        s.includes('MARTECH') ||
        s.startsWith('A2') ||
        sp.includes('MARKET') ||
        sp.includes('MARTECH')) {
        return 'Marketing';
    }
    if (s === 'FINANCE' ||
        s.includes('FIN') ||
        s.includes('BFSI') ||
        s.startsWith('A1') ||
        sp.includes('FIN') ||
        sp.includes('BFSI') ||
        sp.includes('BANKING')) {
        return 'Finance';
    }
    if (prog === 'MBA') {
        return 'Finance';
    }
    return stream || 'MCA';
}
export function sanitizeDatabase(database) {
    if (Array.isArray(database.students)) {
        const studentMap = new Map();
        (initialDatabase.students || []).forEach(s => {
            if (s['Student ID'])
                studentMap.set(s['Student ID'], s);
        });
        database.students.forEach(s => {
            if (s['Student ID']) {
                const existing = studentMap.get(s['Student ID']) || {};
                studentMap.set(s['Student ID'], { ...existing, ...s });
            }
        });
        if (!studentMap.has('P04KU24M015060')) {
            studentMap.set('P04KU24M015060', {
                'Student ID': 'P04KU24M015060',
                'College Registration/USN': 'P04KU24M015060',
                'Full Name': 'Chethan',
                Programme: 'MBA',
                Batch: '2024-26',
                'Primary Specialisation': 'Marketing',
                'Secondary Specialisation': null,
                'Assigned Training Stream': 'Marketing',
                Email: 'chethan.sims@gmail.com',
                Mobile: '9876543210',
                'Registration Date': '03-Sep-2026',
                'Internship Status': 'In Progress',
                'Training Participation Status': 'Registered',
                'Placement Interest': 'Seeking Placement',
                'Record Updated On': null,
            });
        }
        database.students = Array.from(studentMap.values())
            .map(s => {
            const updated = { ...s };
            if (updated['Student ID'] === 'P03KU24M015062') {
                updated['Primary Specialisation'] = 'Business Analytics';
                updated['Assigned Training Stream'] = 'Business Analyst';
            }
            return {
                ...updated,
                'Assigned Training Stream': normalizeStreamName(updated['Assigned Training Stream'], updated.Programme, updated['Primary Specialisation']),
            };
        });
    }
    if (Array.isArray(database.assessmentAttempts)) {
        const attemptMap = new Map();
        (initialDatabase.assessmentAttempts || []).forEach(a => {
            if (a['Attempt ID'])
                attemptMap.set(a['Attempt ID'], a);
        });
        database.assessmentAttempts.forEach(a => {
            if (a['Attempt ID']) {
                const existing = attemptMap.get(a['Attempt ID']) || {};
                attemptMap.set(a['Attempt ID'], { ...existing, ...a });
            }
        });
        database.assessmentAttempts = Array.from(attemptMap.values());
    }
    if (Array.isArray(database.assessmentScores)) {
        const scoreMap = new Map();
        (initialDatabase.assessmentScores || []).forEach(s => {
            if (s['Score ID'])
                scoreMap.set(s['Score ID'], s);
        });
        database.assessmentScores.forEach(s => {
            if (s['Score ID']) {
                const existing = scoreMap.get(s['Score ID']) || {};
                scoreMap.set(s['Score ID'], { ...existing, ...s });
            }
        });
        database.assessmentScores = Array.from(scoreMap.values());
    }
    if (Array.isArray(database.companies)) {
        if (database.companies.length > 0 && (!database.companies[0]['Company ID'] || !database.companies[0]['Company Name'])) {
            database.companies = [...initialDatabase.companies];
        }
        const defaultStreamMap = new Map();
        const defaultRoleMap = new Map();
        const defaultJdMap = new Map();
        (initialDatabase.companies || []).forEach((c) => {
            if (c['Company ID']) {
                if (c['Mapped Stream'])
                    defaultStreamMap.set(c['Company ID'], c['Mapped Stream']);
                if (c['Job Role'])
                    defaultRoleMap.set(c['Company ID'], c['Job Role']);
                if (c['JD'])
                    defaultJdMap.set(c['Company ID'], c['JD']);
            }
        });
        database.companies = database.companies
            .filter(c => c['Company ID'] !== 'COMP-646' && c['Company Name'] !== 'Mona Cream Jobs')
            .map(c => ({
            ...c,
            Website: null,
            'Company Name': c['Company Name'] === 'Radall' ? 'Radiall' : c['Company Name'],
            'Relationship Owner': 'Rareminds Corporate Relations',
            'Mapped Stream': defaultStreamMap.get(c['Company ID']) || c['Mapped Stream'] || 'Marketing',
            'Job Role': defaultRoleMap.get(c['Company ID']) || c['Job Role'] || 'Business Associate',
            JD: defaultJdMap.get(c['Company ID']) || c['JD'] || null,
        }));
    }
    if (Array.isArray(database.opportunities)) {
        const hasVcm = database.opportunities.some(o => o['Opportunity ID'] === 'EXP-MKT-VCM');
        if (!hasVcm) {
            const vcmOpp = (initialDatabase.opportunities || []).find(o => o['Opportunity ID'] === 'EXP-MKT-VCM');
            if (vcmOpp) {
                database.opportunities.unshift(vcmOpp);
            }
        }
        database.opportunities = database.opportunities
            .filter(o => o['Opportunity ID'] !== 'EXP-MBA-MONA' && o['Company Name'] !== 'Mona Cream Jobs')
            .map(o => ({
            ...o,
            'Company Name': o['Company Name'] === 'Radall' ? 'Radiall' : o['Company Name'],
            'Opportunity ID': o['Opportunity ID'] === 'EXP-MBA-RADALL' ? 'EXP-MBA-RADIALL' : o['Opportunity ID'],
            'JD Description': typeof o['JD Description'] === 'string' ? o['JD Description'].replace(/Radall/g, 'Radiall') : o['JD Description'],
        }));
    }
    if (Array.isArray(database.applications)) {
        const appMap = new Map();
        (initialDatabase.applications || []).forEach((a) => {
            if (a['Application ID'])
                appMap.set(a['Application ID'], a);
        });
        database.applications.forEach((a) => {
            if (a['Application ID']) {
                const masterRec = appMap.get(a['Application ID']);
                if (masterRec) {
                    appMap.set(a['Application ID'], { ...masterRec, ...a });
                } else {
                    appMap.set(a['Application ID'], a);
                }
            }
        });
        database.applications = Array.from(appMap.values())
            .filter(a => a['Student ID'] !== 'P03KU24M015037' && a['Application ID'] !== 'APP-0037' && a['Company Name'] !== 'Jp Morgan' && a['Opportunity ID'] !== 'EXP-MBA-JPM' && a['Company Name'] !== 'Mona Cream Jobs' && a['Opportunity ID'] !== 'EXP-MBA-MONA')
            .map(a => {
            let updated = {
                ...a,
                'Company Name': a['Company Name'] === 'Radall' ? 'Radiall' : a['Company Name'],
                'Opportunity ID': a['Opportunity ID'] === 'EXP-MBA-RADALL' ? 'EXP-MBA-RADIALL' : a['Opportunity ID'],
            };
            if (updated['Student ID'] === 'P03KU24M015027' && updated['Company Name'] === 'Diageo') {
                updated['Opportunity ID'] = 'EXP-HR-RM';
                updated['Company Name'] = 'Rareminds';
                updated['Specialization'] = 'HR';
                updated['Offered CTC'] = 400000;
                updated['Offered Fixed Pay'] = 360000;
                updated['Offered Variable Pay'] = 40000;
            }
            if (String(updated['Student ID'] || '').includes('S126') || updated['Specialization'] === 'Engineering' || updated['Specialization'] === 'Developers') {
                updated['Specialization'] = 'MCA';
            }
            if (updated['Application ID'] === 'APP-0063') {
                updated['Current Stage'] = 'Rejected';
                updated['Final Outcome'] = 'Rejected';
                updated['Next Action'] = 'Closed';
                updated['Rejection/Withdrawal Reason'] = 'Did not clear interview round';
            }
            if (['APP-0243', 'APP-0245', 'APP-0247', 'APP-0249', 'APP-0251', 'APP-0253', 'APP-0255', 'APP-0257', 'APP-0259', 'APP-0261', 'APP-0263'].includes(updated['Application ID'])) {
                updated['Company Name'] = 'JMR Tech';
                updated['Opportunity ID'] = 'EXP-MCA-JMR';
                updated['Specialization'] = 'MCA';
            }
            return updated;
        });
    }
    if (Array.isArray(database.applications)) {
        database.applicationHistory = backfillApplicationHistory(database);
    }
    if (database.assessmentAttempts && !database.assessmentAttempts.some(a => a['Student ID'] === 'P04KU24M015060')) {
        database.assessmentAttempts.push({
            'Attempt ID': 'ATT-0568',
            'Student ID': 'P04KU24M015060',
            'Assessment Type': 'MBA Aptitude',
            'Assessment Version': null,
            'Assigned Date': '20-Aug-2026',
            'Started Date': '28-Aug-2026',
            'Completed Date': '28-Aug-2026',
            'Completion Status': 'Completed',
            'Overall Score': 38,
            'Maximum Score': 50,
            'Report File ID': null,
        });
    }
    if (database.assessmentScores && !database.assessmentScores.some(s => s['Attempt ID'] === 'ATT-0568')) {
        database.assessmentScores.push({
            'Score ID': 'SCR-0554',
            'Attempt ID': 'ATT-0568',
            'Dimension/Competency': 'Overall Score',
            'Raw Score': 38,
            'Maximum Score': 50,
            'Normalised Score': 76,
            'Proficiency Band': 'Proficient',
            'Assessment Stage': 'Final Evaluation',
            Evaluator: 'Rareminds Assessment Team',
            'Evaluation Date': '29-Aug-2026',
        });
    }
    return database;
}
// ─── Load / Save ─────────────────────────────────────────────────────────────
/** Load the persisted database from localStorage, or fall back to real populated master data. */
export function loadDatabase() {
    if (memoryDb) {
        return memoryDb;
    }
    try {
        const storedVersion = localStorage.getItem(VERSION_STORAGE_KEY);
        // If version is outdated or not set, force clean load of real data
        if (storedVersion !== SCHEMA_VERSION) {
            return resetDatabase();
        }
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            // If parsed contains old dummy SOU-2026 IDs or less than 80 students, discard and reload real data
            const firstId = parsed.students?.[0]?.['Student ID'] || '';
            if (firstId.startsWith('SOU-') ||
                (parsed.students?.length < 70) ||
                (parsed.studentFiles && parsed.studentFiles.length < initialDatabase.studentFiles.length)) {
                return resetDatabase();
            }
            const merged = { ...initialDatabase };
            Object.keys(initialDatabase).forEach(key => {
                if (parsed[key] !== undefined) {
                    merged[key] = parsed[key];
                }
            });
            const clean = sanitizeDatabase(merged);
            saveDatabase(clean);
            return clean;
        }
    }
    catch {
        // corrupted storage — reset
    }
    return resetDatabase();
}
/** Persist the full database snapshot to localStorage. */
export function saveDatabase(db) {
    const sanitized = sanitizeDatabase(db);
    memoryDb = sanitized;
    try {
        // Evict any older database version snapshots to stay comfortably below quota
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith('rareminds_portal_real_db_') && k !== STORAGE_KEY) {
                localStorage.removeItem(k);
            }
        }
        localStorage.setItem(VERSION_STORAGE_KEY, SCHEMA_VERSION);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
    }
    catch (err) {
        console.warn('[dataService] Could not persist to localStorage — storage may be full.', err);
    }
}
/** Wipe persisted dummy data and restore real populated master database. */
export function resetDatabase() {
    try {
        // Clear old database keys, PRESERVING active auth session and user credentials
        const keysToRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k &&
                k.startsWith('rareminds_') &&
                !k.includes('auth_session') &&
                !k.includes('users_db')) {
                keysToRemove.push(k);
            }
        }
        keysToRemove.forEach(k => localStorage.removeItem(k));
    }
    catch { }
    const defaults = sanitizeDatabase({ ...initialDatabase });
    saveDatabase(defaults);
    return defaults;
}
// ─── CRUD Helpers ────────────────────────────────────────────────────────────
/** Fetch all records for a given module ID. */
export function fetchRecords(db, moduleId) {
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]))
        return [];
    return db[key];
}
/**
 * Create a new record in the specified module.
 * Returns the updated DatabaseState.
 */
const FUNNEL_STAGE_ORDER = ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Joined'];

function getStageChainForApplication(app) {
    const stage = String(app?.['Current Stage'] || 'Applied').trim();
    const outcome = String(app?.['Final Outcome'] || '').trim();
    if (stage === 'Joined' || outcome === 'Joined') {
        return ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Joined'];
    }
    if (stage === 'Offered' || stage === 'Accepted') {
        return ['Applied', 'Shortlisted', 'Interview', 'Offered'];
    }
    if (stage === 'Interview') {
        return ['Applied', 'Shortlisted', 'Interview'];
    }
    if (stage === 'Shortlisted' || stage === 'Assessment' || stage === 'Screening') {
        return ['Applied', 'Shortlisted'];
    }
    if (['Rejected', 'Withdrawn', 'On Hold', 'Position Hold'].includes(stage)) {
        return ['Applied', stage];
    }
    return ['Applied'];
}

function getNextEventId(historyList) {
    let maxNum = 0;
    (historyList || []).forEach(h => {
        const m = String(h?.['Event ID'] || '').match(/^EVT-(\d+)$/i);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    return `EVT-${String(maxNum + 1).padStart(4, '0')}`;
}

function buildHistoryEvent(eventId, app, prevStage, newStage, eventDate) {
    return {
        'Event ID': eventId,
        'Application ID': app['Application ID'],
        'Student ID': app['Student ID'] || null,
        'Student Name': app['Student Name'] || null,
        'Opportunity ID': app['Opportunity ID'] || null,
        'Company Name': app['Company Name'] || null,
        'Event Date': eventDate || app['Stage Updated On'] || app['Applied On'] || null,
        'Previous Stage': prevStage || null,
        'New Stage': newStage,
        'Interview Round': newStage === 'Interview' ? 'Round 1' : null,
        'Interview Date': newStage === 'Interview' ? (app['Stage Updated On'] || null) : null,
        Result: app['Final Outcome'] || 'Ongoing',
    };
}

/**
 * Backfill / migrate single-row application records into multi-row stage transitions
 * in applicationHistory based on each candidate's current furthest stage.
 */
export function backfillApplicationHistory(database) {
    const apps = Array.isArray(database?.applications) ? database.applications : [];
    const history = Array.isArray(database?.applicationHistory) ? [...database.applicationHistory] : [];
    const existingKeys = new Set(history.map(h => `${h['Application ID']}::${h['New Stage']}`));
    let maxNum = 0;
    history.forEach(h => {
        const m = String(h?.['Event ID'] || '').match(/^EVT-(\d+)$/i);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
    });
    apps.forEach(app => {
        const chain = getStageChainForApplication(app);
        chain.forEach((stage, idx) => {
            const key = `${app['Application ID']}::${stage}`;
            if (!existingKeys.has(key)) {
                maxNum++;
                const evtId = `EVT-${String(maxNum).padStart(4, '0')}`;
                const prev = idx > 0 ? chain[idx - 1] : null;
                const dateVal = idx === 0 ? app['Applied On'] : (app['Stage Updated On'] || app['Applied On']);
                history.push(buildHistoryEvent(evtId, app, prev, stage, dateVal));
                existingKeys.add(key);
            }
        });
    });
    return history;
}

export function createRecord(db, moduleId, record) {
    assertPermission('CREATE', `add record to ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]))
        return db;
    let updatedHistory = db.applicationHistory || [];
    let createdEvt = null;
    if (key === 'applications') {
        const stage = record['Current Stage'] || 'Applied';
        createdEvt = buildHistoryEvent(getNextEventId(updatedHistory), record, null, stage, record['Applied On']);
        updatedHistory = [createdEvt, ...updatedHistory];
    }
    const updated = {
        ...db,
        [key]: [record, ...db[key]],
        ...(key === 'applications' ? { applicationHistory: updatedHistory } : {}),
    };
    saveDatabase(updated);
    syncRecordCreationToGoogleSheet(moduleId, record, updated[key]);
    if (createdEvt) {
        syncRecordCreationToGoogleSheet('application-history', createdEvt, updated.applicationHistory);
    }
    return updated;
}
/**
 * Update a record identified by primaryId in the specified module.
 * Returns the updated DatabaseState.
 */
export function updateRecord(db, moduleId, primaryId, primaryValue, updates) {
    assertPermission('UPDATE', `edit record in ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]))
        return db;
    let updatedHistory = db.applicationHistory || [];
    let transitionEvt = null;
    if (key === 'applications' && updates['Current Stage']) {
        const existingApp = db[key].find(rec => rec[primaryId] === primaryValue);
        if (existingApp && existingApp['Current Stage'] !== updates['Current Stage']) {
            const mergedApp = { ...existingApp, ...updates };
            transitionEvt = buildHistoryEvent(
                getNextEventId(updatedHistory),
                mergedApp,
                existingApp['Current Stage'],
                updates['Current Stage'],
                updates['Stage Updated On'] || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-')
            );
            updatedHistory = [transitionEvt, ...updatedHistory];
        }
    }
    const updated = {
        ...db,
        [key]: db[key].map((rec) => rec[primaryId] === primaryValue ? { ...rec, ...updates } : rec),
        ...(transitionEvt ? { applicationHistory: updatedHistory } : {}),
    };
    saveDatabase(updated);
    syncRecordUpdateToGoogleSheet(moduleId, primaryId, primaryValue, updates, updated[key]);
    if (transitionEvt) {
        syncRecordCreationToGoogleSheet('application-history', transitionEvt, updated.applicationHistory);
    }
    return updated;
}
/**
 * Bulk update multiple records identified by primaryValues in the specified module.
 * Automatically logs stage transitions in applicationHistory for applications.
 */
export function bulkUpdateRecords(db, moduleId, primaryId, primaryValues, updates) {
    assertPermission('UPDATE', `bulk update records in ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]) || !Array.isArray(primaryValues) || primaryValues.length === 0)
        return db;
    const targetSet = new Set(primaryValues);
    let updatedHistory = db.applicationHistory || [];
    let historyChanged = false;
    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
    const updatedList = db[key].map((rec) => {
        if (!targetSet.has(rec[primaryId]))
            return rec;
        const merged = { ...rec, ...updates };
        if (key === 'applications' && updates['Current Stage'] && rec['Current Stage'] !== updates['Current Stage']) {
            const evt = buildHistoryEvent(
                getNextEventId(updatedHistory),
                merged,
                rec['Current Stage'],
                updates['Current Stage'],
                updates['Stage Updated On'] || todayStr
            );
            updatedHistory = [evt, ...updatedHistory];
            historyChanged = true;
        }
        return merged;
    });
    const updated = {
        ...db,
        [key]: updatedList,
        ...(historyChanged ? { applicationHistory: updatedHistory } : {}),
    };
    saveDatabase(updated);
    syncBulkImportToGoogleSheet(moduleId, []);
    if (historyChanged) {
        syncBulkImportToGoogleSheet('application-history', []);
    }
    return updated;
}
/**
 * Delete a record identified by primaryId in the specified module.
 * Returns the updated DatabaseState.
 */
export function deleteRecord(db, moduleId, primaryId, primaryValue) {
    assertPermission('DELETE', `delete record from ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]))
        return db;
    const updated = {
        ...db,
        [key]: db[key].filter((rec) => rec[primaryId] !== primaryValue),
    };
    saveDatabase(updated);
    syncRecordDeletionToGoogleSheet(moduleId, primaryId, primaryValue, updated[key]);
    return updated;
}
/**
 * Bulk import records (prepend) for a given module.
 * Skips records that have duplicate primary IDs.
 * Returns { updatedDb, imported, skipped }.
 */
function getNextSequentialId(records, key, prefix, padLen) {
    let maxNum = 0;
    const re = new RegExp(`^${prefix}-(\\d+)$`, 'i');
    (records || []).forEach(r => {
        const m = String(r?.[key] || '').trim().match(re);
        if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxNum) maxNum = n;
        }
    });
    return `${prefix}-${String(maxNum + 1).padStart(padLen, '0')}`;
}
function generateOpportunityId(companyName, programme, existingOpps) {
    const prog = String(programme || 'MBA').toUpperCase().includes('MCA') ? 'MCA' : 'MBA';
    const short = String(companyName || 'COMP').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'OPP';
    const base = `EXP-${prog}-${short}`;
    const existingIds = new Set((existingOpps || []).map(o => String(o['Opportunity ID'] || '').toUpperCase()));
    if (!existingIds.has(base)) return base;
    let idx = 2;
    while (existingIds.has(`${base}-${idx}`)) idx++;
    return `${base}-${idx}`;
}
function findStudentForImport(students, row) {
    const sid = String(row['Student ID'] || '').trim();
    if (sid) {
        const byId = students.find(s => String(s['Student ID'] || '').trim() === sid);
        if (byId) return byId;
    }
    const email = String(row['Email'] || row['Email ID'] || row['learner_email'] || '').trim().toLowerCase();
    if (email) {
        const byEmail = students.find(s => String(s['Email'] || s['Email ID'] || '').trim().toLowerCase() === email);
        if (byEmail) return byEmail;
    }
    const nameNorm = String(row['Student Name'] || row['Full Name'] || '').trim().toLowerCase().replace(/[\s.]+/g, '');
    if (nameNorm) {
        const exact = students.find(s => String(s['Full Name'] || '').trim().toLowerCase().replace(/[\s.]+/g, '') === nameNorm);
        if (exact) return exact;
        return students.find(s => {
            const fn = String(s['Full Name'] || '').trim().toLowerCase().replace(/[\s.]+/g, '');
            return fn && (fn.includes(nameNorm) || nameNorm.includes(fn));
        }) || null;
    }
    return null;
}
/**
 * Bulk import new records (from Excel/CSV upload) with deduplication,
 * automatic ID generation (COMP-XXX, EXP-..., APP-XXXX), and cross-tab linking.
 */
export function bulkImport(db, moduleId, primaryId, newRecords) {
    assertPermission('IMPORT', `bulk import data into ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key])) {
        return { updatedDb: db, imported: 0, skipped: newRecords.length };
    }
    const companies = [...(db.companies || [])];
    const opportunities = [...(db.opportunities || [])];
    const students = db.students || [];
    const existing = [...db[key]];
    const todayStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace(/ /g, '-');
    let companiesModified = false;
    let opportunitiesModified = false;

    const ensureCompany = (compName, defaults = {}) => {
        const cleanName = String(compName || '').trim();
        const found = companies.find(c => String(c['Company Name'] || '').trim().toLowerCase() === cleanName.toLowerCase());
        if (found) return found;
        const newComp = {
            'Company ID': getNextSequentialId(companies, 'Company ID', 'COMP', 3),
            'Company Name': cleanName,
            Industry: defaults.Industry || 'Corporate Partner',
            Website: null,
            Location: defaults.Location || 'Bengaluru',
            'Relationship Owner': 'Rareminds Corporate Relations',
            'Recruiter Name': null,
            'Recruiter Email': null,
            'Recruiter Phone': null,
            'Relationship Status': 'Active',
            'Last Contact Date': todayStr,
            'Next Follow-up': null,
            'Mapped Stream': defaults['Mapped Stream'] || 'Marketing',
            'Job Role': defaults['Job Role'] || 'Campus Placement Drive',
            JD: defaults.JD || null,
        };
        companies.push(newComp);
        companiesModified = true;
        return newComp;
    };

    const ensureOpportunity = (compName, roleTitle, progHint) => {
        const cleanComp = String(compName || '').trim();
        const cleanRole = String(roleTitle || '').trim();
        const match = opportunities.find(o => {
            const sameComp = String(o['Company Name'] || '').trim().toLowerCase() === cleanComp.toLowerCase();
            if (!sameComp) return false;
            if (!cleanRole) return true;
            return String(o['Role Title'] || o['Role'] || '').trim().toLowerCase() === cleanRole.toLowerCase();
        });
        if (match) return match;
        const comp = ensureCompany(cleanComp, { 'Job Role': cleanRole || 'Campus Placement Drive' });
        const oppId = generateOpportunityId(cleanComp, progHint, opportunities);
        const newOpp = {
            'Opportunity ID': oppId,
            'Company ID': comp['Company ID'],
            'Company Name': comp['Company Name'],
            'Role Title': cleanRole || comp['Job Role'] || 'Campus Placement Drive',
            'Opportunity Type': 'Job',
            'Eligible Programme': progHint || 'MBA / MCA',
            'Eligible Streams': progHint === 'MCA' ? 'MCA' : 'Marketing, Finance, HR',
            'Required Skills': null,
            'Eligibility Criteria': null,
            Location: comp.Location || 'Bengaluru',
            'Work Mode': 'Onsite',
            'Fixed Pay': 0,
            'Variable Pay': 0,
            'Total CTC': 0,
            'Salary Period/Currency': 'INR',
            'Openings Count': 5,
            'JD URL': null,
            'Application URL': null,
            'Open Date': todayStr,
            Deadline: null,
            'Opportunity Status': 'Open',
            'Placement Owner': 'Rareminds Corporate Relations',
            'Last Verified On': todayStr,
            'JD Description': null,
        };
        if (!comp.JD) comp.JD = oppId;
        opportunities.push(newOpp);
        opportunitiesModified = true;
        return newOpp;
    };

    const toImport = [];
    let skipped = 0;

    if (key === 'companies') {
        const existingIds = new Set(companies.map(r => String(r['Company ID'] || '').trim()));
        const existingNames = new Set(companies.map(r => String(r['Company Name'] || '').trim().toLowerCase()));
        newRecords.forEach(raw => {
            const rec = { ...raw };
            const nameNorm = String(rec['Company Name'] || '').trim().toLowerCase();
            if (nameNorm && existingNames.has(nameNorm)) {
                skipped++;
                return;
            }
            if (!String(rec['Company ID'] || '').trim()) {
                rec['Company ID'] = getNextSequentialId([...companies, ...toImport], 'Company ID', 'COMP', 3);
            }
            if (existingIds.has(String(rec['Company ID']).trim())) {
                skipped++;
                return;
            }
            existingIds.add(String(rec['Company ID']).trim());
            if (nameNorm) existingNames.add(nameNorm);
            toImport.push(rec);
        });
    }
    else if (key === 'opportunities') {
        const existingIds = new Set(opportunities.map(r => String(r['Opportunity ID'] || '').trim()));
        newRecords.forEach(raw => {
            const rec = { ...raw };
            if (!String(rec['Company ID'] || '').trim() && String(rec['Company Name'] || '').trim()) {
                const comp = ensureCompany(rec['Company Name'], { 'Job Role': rec['Role Title'] });
                rec['Company ID'] = comp['Company ID'];
                rec['Company Name'] = comp['Company Name'];
            }
            if (!String(rec['Opportunity ID'] || '').trim()) {
                rec['Opportunity ID'] = generateOpportunityId(rec['Company Name'], rec['Eligible Programme'], [...opportunities, ...toImport]);
            }
            const oppId = String(rec['Opportunity ID']).trim();
            if (existingIds.has(oppId)) {
                skipped++;
                return;
            }
            existingIds.add(oppId);
            toImport.push(rec);
        });
    }
    else if (key === 'applications') {
        const existingIds = new Set(existing.map(r => String(r['Application ID'] || '').trim()));
        const existingPairs = new Set(existing.map(r => `${r['Student ID']}::${r['Opportunity ID']}`));
        newRecords.forEach(raw => {
            const rec = { ...raw };
            const matchedStudent = findStudentForImport(students, rec);
            if (matchedStudent) {
                if (!String(rec['Student ID'] || '').trim()) rec['Student ID'] = matchedStudent['Student ID'];
                if (!String(rec['Student Name'] || '').trim()) rec['Student Name'] = matchedStudent['Full Name'];
                if (!String(rec.Specialization || '').trim()) {
                    rec.Specialization = matchedStudent['Primary Specialisation'] || (matchedStudent.Programme === 'MCA' ? 'MCA' : 'General Management');
                }
            }
            if (!String(rec['Student ID'] || '').trim()) {
                skipped++;
                return;
            }
            const oppIdRaw = String(rec['Opportunity ID'] || '').trim();
            if (oppIdRaw) {
                const matchedOpp = opportunities.find(o => String(o['Opportunity ID'] || '').trim() === oppIdRaw);
                if (matchedOpp) {
                    if (!String(rec['Company Name'] || '').trim()) rec['Company Name'] = matchedOpp['Company Name'];
                    if (!String(rec['Role Title'] || '').trim() && matchedOpp['Role Title']) rec['Role Title'] = matchedOpp['Role Title'];
                }
            }
            else if (String(rec['Company Name'] || '').trim()) {
                const matchedOpp = ensureOpportunity(rec['Company Name'], rec['Role Title'] || rec.Role, matchedStudent?.Programme);
                rec['Opportunity ID'] = matchedOpp['Opportunity ID'];
                rec['Company Name'] = matchedOpp['Company Name'];
                if (!String(rec['Role Title'] || '').trim() && matchedOpp['Role Title']) rec['Role Title'] = matchedOpp['Role Title'];
            }
            if (!String(rec['Application ID'] || '').trim()) {
                rec['Application ID'] = getNextSequentialId([...existing, ...toImport], 'Application ID', 'APP', 4);
            }
            const appId = String(rec['Application ID']).trim();
            const pairKey = `${rec['Student ID']}::${rec['Opportunity ID']}`;
            if (existingIds.has(appId) || (rec['Student ID'] && rec['Opportunity ID'] && existingPairs.has(pairKey))) {
                skipped++;
                return;
            }
            if (!String(rec['Current Stage'] || '').trim()) rec['Current Stage'] = 'Applied';
            if (!String(rec['Applied On'] || '').trim()) rec['Applied On'] = todayStr;
            if (!String(rec['Final Outcome'] || '').trim()) rec['Final Outcome'] = 'Ongoing';
            existingIds.add(appId);
            existingPairs.add(pairKey);
            toImport.push(rec);
        });
    }
    else {
        const existingIds = new Set(existing.map((r) => r[primaryId]));
        newRecords.forEach(r => {
            if (existingIds.has(r[primaryId])) {
                skipped++;
            }
            else {
                existingIds.add(r[primaryId]);
                toImport.push(r);
            }
        });
    }

    const updatedDb = {
        ...db,
        companies: key === 'companies' ? [...toImport, ...companies] : companies,
        opportunities: key === 'opportunities' ? [...toImport, ...opportunities] : opportunities,
        [key]: [...toImport, ...(key === 'companies' ? companies : key === 'opportunities' ? opportunities : existing)],
    };
    saveDatabase(updatedDb);
    if (toImport.length > 0) {
        syncBulkImportToGoogleSheet(moduleId, toImport);
        if (key === 'applications') {
            syncBulkImportToGoogleSheet('application-history', []);
        }
    }
    if (companiesModified && moduleId !== 'companies') {
        syncBulkImportToGoogleSheet('companies', []);
    }
    if (opportunitiesModified && moduleId !== 'opportunities') {
        syncBulkImportToGoogleSheet('opportunities', []);
    }
    return { updatedDb, imported: toImport.length, skipped };
}
/**
 * Upsert a single student attendance status for a session.
 */
export function upsertAttendanceMatrixRecord(db, sessionId, studentId, newStatus) {
    assertPermission('UPDATE', 'modify student attendance records');
    const existingIdx = db.attendance.findIndex(a => a['Session ID'] === sessionId && a['Student ID'] === studentId);
    let updatedAttendance;
    if (existingIdx >= 0) {
        updatedAttendance = db.attendance.map((rec, idx) => idx === existingIdx
            ? {
                ...rec,
                'Attendance Status': newStatus,
                'Recorded On': new Date().toISOString().split('T')[0],
            }
            : rec);
    }
    else {
        const nextId = `ATTEND-${String(db.attendance.length + 1).padStart(4, '0')}`;
        const newRecord = {
            'Attendance ID': nextId,
            'Session ID': sessionId,
            'Student ID': studentId,
            'Expected to Attend': 'Yes',
            'Attendance Status': newStatus,
            'Minutes Attended': newStatus === 'Present' ? 60 : newStatus === 'Late' ? 45 : 0,
            'Absence Reason': newStatus === 'Absent' ? 'Unexcused' : null,
            'Recorded By': 'Trainer / Portal',
            'Recorded On': new Date().toISOString().split('T')[0],
            'Follow-up Required': newStatus === 'Absent' ? 'Yes' : 'No',
            'Follow-up Owner': 'Delivery Lead',
            'Follow-up Status': 'Pending',
        };
        updatedAttendance = [newRecord, ...db.attendance];
    }
    const updatedDb = {
        ...db,
        attendance: updatedAttendance,
    };
    saveDatabase(updatedDb);
    return updatedDb;
}
/**
 * Add a new Date / Session Column and initialize attendance for relevant students.
 */
export function createAttendanceSessionColumn(db, sessionData, defaultStatus = 'Present') {
    assertPermission('CREATE', 'create attendance session column');
    // 1. Check or create Session in db.sessions
    const sessionExists = db.sessions.some(s => s['Session ID'] === sessionData.sessionId);
    let updatedSessions = db.sessions;
    if (!sessionExists) {
        const newSession = {
            'Session ID': sessionData.sessionId,
            'Programme': sessionData.programme,
            'Training Stream/Group': sessionData.trainingStream || 'All',
            'Module': 'Core Capability Training',
            'Session Topic': sessionData.sessionTopic,
            'Target Competency': 'Domain Knowledge & Employability',
            'Delivery Mode': 'In-Person Workshop',
            'Planned Date': sessionData.plannedDate,
            'Planned Start': '09:30',
            'Planned End': '11:30',
            'Planned Learning Hours': 2,
            'Trainer': sessionData.trainer || 'Senior Faculty / Industry Trainer',
            'Actual Date': sessionData.plannedDate,
            'Actual Start': '09:30',
            'Actual End': '11:30',
            'Actual Learning Hours': 2,
            'Session Status': 'Completed',
            'Completion Evidence URL': null,
            'Variance Reason': null,
            'Revised Date': null,
            'Verified By': 'Academic Delivery Manager',
        };
        updatedSessions = [newSession, ...db.sessions];
    }
    // 2. Identify target students
    const targetStudents = db.students.filter(s => {
        if (sessionData.programme !== 'All' && s.Programme !== sessionData.programme) {
            return false;
        }
        if (sessionData.trainingStream &&
            sessionData.trainingStream !== 'All' &&
            s['Assigned Training Stream'] !== sessionData.trainingStream) {
            return false;
        }
        return true;
    });
    // 3. Create attendance records for each student
    const existingSet = new Set(db.attendance
        .filter(a => a['Session ID'] === sessionData.sessionId)
        .map(a => a['Student ID']));
    const newAttendanceRecords = [];
    targetStudents.forEach((st, idx) => {
        if (!existingSet.has(st['Student ID'])) {
            const attendId = `ATTEND-${String(db.attendance.length + newAttendanceRecords.length + 1).padStart(4, '0')}`;
            newAttendanceRecords.push({
                'Attendance ID': attendId,
                'Session ID': sessionData.sessionId,
                'Student ID': st['Student ID'],
                'Expected to Attend': 'Yes',
                'Attendance Status': defaultStatus,
                'Minutes Attended': defaultStatus === 'Present' ? 120 : defaultStatus === 'Late' ? 90 : 0,
                'Absence Reason': defaultStatus === 'Absent' ? 'Unexcused' : null,
                'Recorded By': sessionData.trainer || 'Session Faculty',
                'Recorded On': sessionData.plannedDate,
                'Follow-up Required': defaultStatus === 'Absent' ? 'Yes' : 'No',
                'Follow-up Owner': 'Delivery Lead',
                'Follow-up Status': 'Pending',
            });
        }
    });
    const updatedDb = {
        ...db,
        sessions: updatedSessions,
        attendance: [...newAttendanceRecords, ...db.attendance],
    };
    saveDatabase(updatedDb);
    return updatedDb;
}
