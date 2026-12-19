import React, { useState, useEffect, useCallback } from 'react';
import { AppLayout } from '@/components/layout/AppLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { Student360Page } from '@/pages/Student360Page';
import { GenericModulePage } from '@/pages/GenericModulePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { LoginPage } from '@/pages/LoginPage';
import { AccessDeniedPage } from '@/pages/AccessDeniedPage';
import { AdminOfferInterviewTracker } from '@/components/common/AdminOfferInterviewTracker';
import { initialDatabase, MODULE_DATA_KEY_MAP } from '@/data/mockData';
import { MODULES_CONFIG } from '@/config/modulesConfig';
import { loadDatabase, saveDatabase, resetDatabase, createRecord, updateRecord, bulkUpdateRecords, deleteRecord, bulkImport, upsertAttendanceMatrixRecord, createAttendanceSessionColumn, } from '@/services/dataService';
import { getAuthSession, setAuthSession, logout as authLogout } from '@/services/authService';
import { autoPullFromGoogleSheets } from '@/services/googleSheetsService';
// ─── URL Hash Utilities ──────────────────────────────────────────────────────
function getInitialRoute(isAuthenticated) {
    try {
        const hash = window.location.hash.replace('#', '').split('?')[0];
        if (!isAuthenticated)
            return 'login';
        if (!hash ||
            hash === 'login' ||
            hash === 'start-here' ||
            hash === 'commitments' ||
            hash === 'finance' ||
            hash === 'assessment-scores' ||
            hash === 'session-tasks' ||
            hash === 'application-history')
            return 'dashboard';
        return hash;
    }
    catch {
        return isAuthenticated ? 'dashboard' : 'login';
    }
}
function getHashParam(param) {
    try {
        const parts = window.location.hash.split('?');
        if (parts.length < 2)
            return null;
        const searchParams = new URLSearchParams(parts[1]);
        return searchParams.get(param);
    }
    catch {
        return null;
    }
}
function setHash(route, params) {
    try {
        let hash = '#' + route;
        if (params && Object.keys(params).length > 0) {
            const sp = new URLSearchParams(params);
            hash += '?' + sp.toString();
        }
        window.history.pushState(null, '', hash);
    }
    catch {
        // Ignore
    }
}
// ─── App Component ───────────────────────────────────────────────────────────
export const App = () => {
    // ── Authentication Session State ───────────────────────────────────────────
    const [session, setSession] = useState(() => getAuthSession());
    // ── Database State: load from localStorage on mount ──────────────────────
    const [db, setDb] = useState(() => loadDatabase());
    const [currentRoute, setCurrentRoute] = useState(() => getInitialRoute(!!session));
    const [selectedStudentId, setSelectedStudentId] = useState(() => getHashParam('student') || db.students?.[0]?.['Student ID'] || 'P03KU24M015038');
    // Sync hash if session is missing
    useEffect(() => {
        if (!session) {
            if (window.location.hash !== '#login') {
                window.location.hash = '#login';
            }
            setCurrentRoute('login');
        }
    }, [session]);
    // Auto-verify and purge legacy dummy data on startup + auto-pull latest Google Sheet edits (startup, focus, 60s poll)
    useEffect(() => {
        const firstId = db.students?.[0]?.['Student ID'] || '';
        if (firstId.startsWith('SOU-') || firstId.startsWith('SIMS_')) {
            setDb(resetDatabase());
        }
        let cancelled = false;
        const runAutoPull = () => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden')
                return;
            autoPullFromGoogleSheets().then(updatedDb => {
                if (!cancelled && updatedDb)
                    setDb(updatedDb);
            });
        };
        runAutoPull();
        const intervalId = setInterval(runAutoPull, 15000);
        const handleVisibility = () => {
            if (document.visibilityState === 'visible')
                runAutoPull();
        };
        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('focus', runAutoPull);
        return () => {
            cancelled = true;
            clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('focus', runAutoPull);
        };
    }, []);
    // Record Drawer State
    const [activeDrawerRecord, setActiveDrawerRecord] = useState(null);
    const [activeDrawerModule, setActiveDrawerModule] = useState(null);
    // Upload Modal State
    const [isUploadOpen, setIsUploadOpen] = useState(false);
    const [uploadDefaultModule, setUploadDefaultModule] = useState('students');
    // ── Persist DB to localStorage whenever it changes ─────────────────────────
    useEffect(() => {
        saveDatabase(db);
    }, [db]);
    // ── URL Hash Routing: sync route → hash ──────────────────────────────────
    const navigate = useCallback((route, params) => {
        setCurrentRoute(route);
        setHash(route, params);
        // Reset the drawer when navigating
        setActiveDrawerRecord(null);
        setActiveDrawerModule(null);
    }, []);
    // ── URL Hash Routing: sync hash → route (browser back/forward) ────────────
    useEffect(() => {
        const handlePopState = () => {
            const activeSession = getAuthSession();
            if (!activeSession) {
                setSession(null);
                setCurrentRoute('login');
                window.location.hash = '#login';
                return;
            }
            let route = window.location.hash.replace('#', '').split('?')[0] || 'dashboard';
            if (!route ||
                route === 'login' ||
                route === 'start-here' ||
                route === 'commitments' ||
                route === 'finance' ||
                route === 'assessment-scores' ||
                route === 'session-tasks' ||
                route === 'application-history') {
                route = 'dashboard';
                window.location.hash = '#dashboard';
            }
            const studentParam = getHashParam('student');
            setCurrentRoute(route);
            if (route === 'student-360' && studentParam) {
                setSelectedStudentId(studentParam);
            }
        };
        window.addEventListener('popstate', handlePopState);
        return () => window.removeEventListener('popstate', handlePopState);
    }, []);
    // ── Logout Handler ────────────────────────────────────────────────────────
    const handleLogout = useCallback(() => {
        authLogout();
        setSession(null);
        setCurrentRoute('login');
        window.location.hash = '#login';
        setActiveDrawerRecord(null);
        setActiveDrawerModule(null);
    }, []);
    // ── Login Success Handler ─────────────────────────────────────────────────
    const handleLoginSuccess = useCallback((newSession) => {
        setSession(newSession);
        setCurrentRoute('dashboard');
        setHash('dashboard');
    }, []);
    // ── Compute sidebar record counts ─────────────────────────────────────────
    const counts = {
        'students': db.students.length,
        'assessment-attempts': db.assessmentAttempts.length,
        'assessment-scores': db.assessmentScores.length,
        'career-profiles': db.careerProfiles.length,
        'student-files': db.studentFiles.length,
        'sessions': db.sessions.length,
        'attendance': db.attendance.length,
        'student-submissions': db.studentSubmissions.length,
        'companies': db.companies.length,
        'opportunities': db.opportunities.length,
        'applications': db.applications.length,
    };
    // ── Navigation Handlers ───────────────────────────────────────────────────
    const handleStudentClick = (studentId) => {
        setSelectedStudentId(studentId);
        navigate('student-360', { student: studentId });
    };
    const handleRelatedClick = (targetModule, id) => {
        if (!targetModule || !id)
            return;
        const cleanId = String(id).trim();
        if (targetModule === 'students') {
            handleStudentClick(cleanId);
            return;
        }
        const config = MODULES_CONFIG[targetModule];
        if (!config)
            return;
        // Look up the matching record in the database
        const dataKey = MODULE_DATA_KEY_MAP[targetModule];
        const records = dataKey ? db[dataKey] : null;
        if (Array.isArray(records)) {
            const found = records.find((r) => String(r[config.primaryId] || '').trim().toLowerCase() === cleanId.toLowerCase() ||
                String(r['Opportunity ID'] || '').trim().toLowerCase() === cleanId.toLowerCase() ||
                String(r['Company ID'] || '').trim().toLowerCase() === cleanId.toLowerCase());
            if (found) {
                // Open the record drawer directly in place
                setActiveDrawerRecord(found);
                setActiveDrawerModule(config);
                return;
            }
        }
        // Fallback: navigate to module page if specific record is not found
        navigate(targetModule);
    };
    const handleRowClick = (record, moduleConfig) => {
        setActiveDrawerRecord(record);
        setActiveDrawerModule(moduleConfig);
    };
    // ── CRUD Handlers with RBAC Safety ────────────────────────────────────────
    /** Add a new record to a module */
    const handleAddRecord = (moduleId, record) => {
        try {
            if (session && !getAuthSession()) {
                setAuthSession(session);
            }
            setDb(prev => createRecord(prev, moduleId, record));
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to add record.');
        }
    };
    /** Quick-create a company in Market Opportunity from Opportunity Modal / JD Auto-Fill */
    const handleQuickCreateCompany = (companyName) => {
        const cleanName = String(companyName || '').trim();
        if (!cleanName) return null;
        const existing = (db.companies || []).find(c => String(c['Company Name'] || '').trim().toLowerCase() === cleanName.toLowerCase());
        if (existing) return existing;
        const maxNum = (db.companies || []).reduce((max, c) => {
            const m = String(c['Company ID'] || '').match(/COMP-(\d+)/i);
            return m ? Math.max(max, parseInt(m[1], 10)) : max;
        }, 0);
        const nextId = `COMP-${String(maxNum + 1).padStart(3, '0')}`;
        const newCompany = {
            'Company ID': nextId,
            'Company Name': cleanName,
            'Industry': 'Corporate',
            'Outreach Status': 'Active',
            'Partnership Status': 'Active',
        };
        handleAddRecord('companies', newCompany);
        return newCompany;
    };
    /** Edit an existing record in a module */
    const handleEditRecord = (moduleId, primaryId, primaryValue, updates) => {
        try {
            if (session && !getAuthSession()) {
                setAuthSession(session);
            }
            setDb(prev => updateRecord(prev, moduleId, primaryId, primaryValue, updates));
            // If drawer is showing this record, update it
            if (activeDrawerRecord && activeDrawerRecord[primaryId] === primaryValue) {
                setActiveDrawerRecord({ ...activeDrawerRecord, ...updates });
            }
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to edit record.');
        }
    };
    /** Bulk update multiple records at once */
    const handleBulkUpdateRecords = (moduleId, primaryId, primaryValues, updates) => {
        try {
            if (session && !getAuthSession()) {
                setAuthSession(session);
            }
            setDb(prev => bulkUpdateRecords(prev, moduleId, primaryId, primaryValues, updates));
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to bulk update records.');
        }
    };
    /** Delete a record from a module */
    const handleDeleteRecord = (moduleId, primaryId, primaryValue) => {
        try {
            if (session && !getAuthSession()) {
                setAuthSession(session);
            }
            setDb(prev => deleteRecord(prev, moduleId, primaryId, primaryValue));
            // Close drawer if it was showing this record
            if (activeDrawerRecord && activeDrawerRecord[primaryId] === primaryValue) {
                setActiveDrawerRecord(null);
                setActiveDrawerModule(null);
            }
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to delete record.');
        }
    };
    /** Import records from UploadModal (real SheetJS parsed rows) */
    const handleImportSuccess = (moduleId, newRecords, _imported, _skipped) => {
        try {
            const moduleConfig = MODULES_CONFIG[moduleId];
            const primaryId = moduleConfig?.primaryId || '';
            const { updatedDb, imported, skipped } = bulkImport(db, moduleId, primaryId, newRecords);
            setDb(updatedDb);
            return { imported, skipped };
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to import records.');
            return { imported: 0, skipped: newRecords.length };
        }
    };
    /** Reset all data to original mock workbook data */
    const handleResetDatabase = () => {
        try {
            setDb(resetDatabase());
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to reset database.');
        }
    };
    /** Real-time single attendance matrix cell toggle / update */
    const handleUpsertAttendance = useCallback((sessionId, studentId, status) => {
        try {
            setDb(prevDb => upsertAttendanceMatrixRecord(prevDb, sessionId, studentId, status));
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to update attendance.');
        }
    }, []);
    /** Add new attendance date / session column */
    const handleAddSessionColumn = useCallback((sessionData, defaultStatus) => {
        try {
            setDb(prevDb => createAttendanceSessionColumn(prevDb, sessionData, defaultStatus));
        }
        catch (err) {
            alert(err.message || '403 Forbidden: Insufficient permissions to create session column.');
        }
    }, []);
    // ── Unauthenticated User Gate ─────────────────────────────────────────────
    if (!session) {
        return <LoginPage onLoginSuccess={handleLoginSuccess} />;
    }
    // ── Page Renderer ─────────────────────────────────────────────────────────
    const renderCurrentPage = () => {
        if (currentRoute === 'dashboard' || currentRoute === 'start-here' || currentRoute === 'assessment-scores') {
            return (<DashboardPage db={db} userRole={session.user.role} onNavigateModule={navigate} onStudentClick={handleStudentClick} />);
        }
        if (currentRoute === 'student-360') {
            return (<Student360Page studentId={selectedStudentId} db={db} onBack={() => navigate('students')} onNavigateModule={navigate} allStudents={db.students} onStudentChange={handleStudentClick} />);
        }
        if (currentRoute === 'offer-tracker') {
            if (session.user.role !== 'RAREMINDS_ADMIN') {
                return (<AccessDeniedPage onGoBack={() => navigate('dashboard')} userRole={session.user.role} />);
            }
            return (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <button type="button" onClick={() => navigate('applications')} className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer">
                                ← Back to SIMS Application
                            </button>
                            <button type="button" onClick={() => navigate('dashboard')} className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 shadow-2xs transition-colors cursor-pointer">
                                ← Back to Dashboard
                            </button>
                        </div>
                    </div>
                    <AdminOfferInterviewTracker
                        students={db.students}
                        applications={db.applications}
                        opportunities={db.opportunities}
                        applicationHistory={db.applicationHistory || []}
                        onStudentClick={handleStudentClick}
                    />
                </div>
            );
        }
        if (currentRoute === 'settings') {
            if (session.user.role === 'COLLEGE_VIEWER') {
                return (<AccessDeniedPage onGoBack={() => navigate('dashboard')} userRole={session.user.role} />);
            }
            return <SettingsPage onResetDatabase={handleResetDatabase} />;
        }
        // Standard 15 Module Pages (01_Students through 15_Finance)
        const moduleConfig = MODULES_CONFIG[currentRoute];
        if (moduleConfig) {
            const dataKey = MODULE_DATA_KEY_MAP[currentRoute];
            const records = dataKey ? db[dataKey] || [] : [];
            return (<GenericModulePage key={currentRoute} moduleConfig={moduleConfig} data={records} allStudents={db.students} allStudentFiles={db.studentFiles} allSessions={db.sessions} allAttendance={db.attendance} allCareerProfiles={db.careerProfiles} allAssessmentAttempts={db.assessmentAttempts} allCompanies={db.companies} allOpportunities={db.opportunities} allApplicationHistory={db.applicationHistory || []} userRole={session.user.role} onRowClick={(rec) => handleRowClick(rec, moduleConfig)} onStudentClick={handleStudentClick} onRelatedClick={handleRelatedClick} onUploadClick={() => {
                setUploadDefaultModule(moduleConfig.id);
                setIsUploadOpen(true);
            }} onAddRecord={handleAddRecord} onBulkAddRecords={handleImportSuccess} onEditRecord={handleEditRecord} onBulkUpdateRecords={handleBulkUpdateRecords} onDeleteRecord={handleDeleteRecord} onUpsertAttendance={handleUpsertAttendance} onAddSessionColumn={handleAddSessionColumn} onCreateCompany={handleQuickCreateCompany} onNavigateOfferTracker={() => navigate('offer-tracker')} />);
        }
        return (<div className="py-16 text-center text-slate-500">
            Page not found. <button onClick={() => navigate('dashboard')} className="text-blue-600 underline">Go to Dashboard</button>
        </div>);
    };
    return (<AppLayout currentRoute={currentRoute} onNavigate={navigate} counts={counts} allStudents={db.students} allStudentFiles={db.studentFiles} allCompanies={db.companies} allOpportunities={db.opportunities} currentUser={session.user} onLogout={handleLogout} activeDrawerRecord={activeDrawerRecord} activeDrawerModule={activeDrawerModule} onEditRecord={handleEditRecord} onDeleteRecord={handleDeleteRecord} onCreateCompany={handleQuickCreateCompany} onCloseDrawer={() => {
        setActiveDrawerRecord(null);
        setActiveDrawerModule(null);
    }} onStudentClick={handleStudentClick} onRelatedClick={handleRelatedClick} isUploadOpen={isUploadOpen} onCloseUpload={() => setIsUploadOpen(false)} uploadDefaultModule={uploadDefaultModule} onImportSuccess={handleImportSuccess} onSyncSuccess={(newDb) => setDb(newDb)}>
        {renderCurrentPage()}
    </AppLayout>);
};
export default App;
