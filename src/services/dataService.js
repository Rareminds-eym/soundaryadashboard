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
const SCHEMA_VERSION = 'v2026.12.09_daksyam_k3a_videos_v80';
const VERSION_STORAGE_KEY = 'rareminds_portal_schema_version';
const STORAGE_KEY = 'rareminds_portal_real_db_v80';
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
                    appMap.set(a['Application ID'], { ...a, ...masterRec });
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
    try {
        // Evict any older database version snapshots to stay comfortably below quota
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith('rareminds_portal_real_db_') && k !== STORAGE_KEY) {
                localStorage.removeItem(k);
            }
        }
        const sanitized = sanitizeDatabase(db);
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
export function createRecord(db, moduleId, record) {
    assertPermission('CREATE', `add record to ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key]))
        return db;
    const updated = {
        ...db,
        [key]: [record, ...db[key]],
    };
    saveDatabase(updated);
    syncRecordCreationToGoogleSheet(moduleId, record);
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
    const updated = {
        ...db,
        [key]: db[key].map((rec) => rec[primaryId] === primaryValue ? { ...rec, ...updates } : rec),
    };
    saveDatabase(updated);
    syncRecordUpdateToGoogleSheet(moduleId, primaryId, primaryValue, updates);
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
    syncRecordDeletionToGoogleSheet(moduleId, primaryId, primaryValue);
    return updated;
}
/**
 * Bulk import records (prepend) for a given module.
 * Skips records that have duplicate primary IDs.
 * Returns { updatedDb, imported, skipped }.
 */
export function bulkImport(db, moduleId, primaryId, newRecords) {
    assertPermission('IMPORT', `bulk import data into ${moduleId}`);
    const key = MODULE_DATA_KEY_MAP[moduleId];
    if (!key || !Array.isArray(db[key])) {
        return { updatedDb: db, imported: 0, skipped: newRecords.length };
    }
    const existing = db[key];
    const existingIds = new Set(existing.map((r) => r[primaryId]));
    const toImport = newRecords.filter(r => !existingIds.has(r[primaryId]));
    const skipped = newRecords.length - toImport.length;
    const updatedDb = {
        ...db,
        [key]: [...toImport, ...existing],
    };
    saveDatabase(updatedDb);
    if (toImport.length > 0) {
        syncBulkImportToGoogleSheet(moduleId, toImport);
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
