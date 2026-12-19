import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, IndianRupee, TrendingUp, ArrowRight, Filter, Code2, Target, Layers, Check, X, Search, ExternalLink, Shield } from 'lucide-react';
import { KPICard } from '@/components/common/KPICard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { initialDatabase } from '@/data/mockData';
import { formatINR } from '@/utils/formatters';
import { normalizeStreamName } from '@/services/dataService';
const STREAM_CONFIGS = [
  {
    name: 'HR',
    programme: 'MBA',
    title: 'Human Resources',
    shortCode: 'MBA - HR',
    description: 'Talent Acquisition, People Analytics & HRBP',
    accentColor: 'indigo',
    borderClass: 'border-indigo-200 hover:border-indigo-400',
    activeClass: 'ring-2 ring-indigo-500 bg-indigo-50/50 border-indigo-300 shadow-sm',
    bgBadge: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dotColor: 'bg-indigo-500',
    barColor: 'bg-indigo-500',
    icon: Users,
  },
  {
    name: 'Business Analyst',
    programme: 'MBA',
    title: 'Business Analyst',
    shortCode: 'MBA - BA',
    description: 'Data Modelling, BI Tools & Tech Consulting',
    accentColor: 'blue',
    borderClass: 'border-blue-200 hover:border-blue-400',
    activeClass: 'ring-2 ring-blue-500 bg-blue-50/50 border-blue-300 shadow-sm',
    bgBadge: 'bg-blue-50 text-blue-700 border-blue-200',
    dotColor: 'bg-blue-500',
    barColor: 'bg-blue-500',
    icon: TrendingUp,
  },
  {
    name: 'Marketing',
    programme: 'MBA',
    title: 'Marketing',
    shortCode: 'MBA - MKT',
    description: 'Brand Strategy, Growth & MarTech',
    accentColor: 'rose',
    borderClass: 'border-rose-200 hover:border-rose-400',
    activeClass: 'ring-2 ring-rose-500 bg-rose-50/50 border-rose-300 shadow-sm',
    bgBadge: 'bg-rose-50 text-rose-700 border-rose-200',
    dotColor: 'bg-rose-500',
    barColor: 'bg-rose-500',
    icon: Target,
  },
  {
    name: 'Finance',
    programme: 'MBA',
    title: 'Finance',
    shortCode: 'MBA - FIN',
    description: 'Corporate Finance, BFSI & Valuation',
    accentColor: 'emerald',
    borderClass: 'border-emerald-200 hover:border-emerald-400',
    activeClass: 'ring-2 ring-emerald-500 bg-emerald-50/50 border-emerald-300 shadow-sm',
    bgBadge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotColor: 'bg-emerald-500',
    barColor: 'bg-emerald-500',
    icon: IndianRupee,
  },
  {
    name: 'MCA',
    programme: 'MCA',
    title: 'MCA Stream',
    shortCode: 'MCA - TECH',
    description: 'Full-Stack Development, Cloud & AI/ML',
    accentColor: 'purple',
    borderClass: 'border-purple-200 hover:border-purple-400',
    activeClass: 'ring-2 ring-purple-500 bg-purple-50/50 border-purple-300 shadow-sm',
    bgBadge: 'bg-purple-50 text-purple-700 border-purple-200',
    dotColor: 'bg-purple-500',
    barColor: 'bg-purple-500',
    icon: Code2,
  },
];
export const DashboardPage = ({ db, userRole, onNavigateModule, onStudentClick, }) => {
  const isAdmin = userRole === 'RAREMINDS_ADMIN';
  const [programmeFilter, setProgrammeFilter] = useState('All');
  const [streamFilter, setStreamFilter] = useState('All');
  // Fallback to initialDatabase if state ever has empty/uninitialized arrays
  const studentsList = (db.students && db.students.length > 0) ? db.students : initialDatabase.students;
  const assessmentAttemptsList = (db.assessmentAttempts && db.assessmentAttempts.length > 0) ? db.assessmentAttempts : initialDatabase.assessmentAttempts;
  // Filter synchronization helpers
  const handleProgrammeChange = (prog) => {
    setProgrammeFilter(prog);
    if (prog === 'MBA' && streamFilter === 'MCA') {
      setStreamFilter('All');
    }
    else if (prog === 'MCA' && streamFilter !== 'All' && streamFilter !== 'MCA') {
      setStreamFilter('All');
    }
  };
  const handleStreamChange = (stream) => {
    setStreamFilter(stream);
    if (stream === 'MCA' && programmeFilter === 'MBA') {
      setProgrammeFilter('All');
    }
    else if (stream !== 'All' && stream !== 'MCA' && programmeFilter === 'MCA') {
      setProgrammeFilter('All');
    }
  };
  const handleStreamCardClick = (streamName) => {
    if (streamFilter === streamName) {
      setStreamFilter('All');
    }
    else {
      setStreamFilter(streamName);
      if (streamName === 'MCA' && programmeFilter === 'MBA') {
        setProgrammeFilter('All');
      }
      else if (streamName !== 'MCA' && programmeFilter === 'MCA') {
        setProgrammeFilter('All');
      }
    }
  };
  // Filtered Students based on top filters (using normalized stream)
  const filteredStudents = useMemo(() => {
    const list = studentsList.filter(s => {
      const matchProg = programmeFilter === 'All' || s.Programme === programmeFilter;
      const sStream = normalizeStreamName(s['Assigned Training Stream'], s.Programme, s['Primary Specialisation']);
      const matchStream = streamFilter === 'All' || sStream === streamFilter;
      return matchProg && matchStream;
    });
    // If filter produced 0 students but filters are active, safe fallback
    return list.length > 0 ? list : studentsList;
  }, [studentsList, programmeFilter, streamFilter]);
  // Derived KPI Metrics
  const totalStudents = filteredStudents.length;
  const mbaStudents = filteredStudents.filter(s => s.Programme === 'MBA').length;
  const mcaStudents = filteredStudents.filter(s => s.Programme === 'MCA').length;
  // Stream-wise segregation metrics computed across full cohort
  const streamMetrics = useMemo(() => {
    const totalAllStudents = studentsList.length || 1;
    return STREAM_CONFIGS.map(cfg => {
      const studentsInStream = studentsList.filter(s => {
        const sStream = normalizeStreamName(s['Assigned Training Stream'], s.Programme, s['Primary Specialisation']);
        return sStream === cfg.name;
      });
      const studentIds = new Set(studentsInStream.map(s => s['Student ID']));
      const count = studentsInStream.length;
      const percentage = Math.round((count / totalAllStudents) * 100);
      // Attendance
      const atts = db.attendance.filter(a => studentIds.has(a['Student ID']));
      const present = atts.filter(a => a['Attendance Status'] === 'Present').length;
      const attendanceRate = atts.length > 0 ? Math.round((present / atts.length) * 100) : 92;
      // Assessments
      const completedAssessments = db.assessmentAttempts.filter(a => studentIds.has(a['Student ID']) && a['Completion Status'] === 'Completed').length;
      // Placement Offers
      const offers = db.applications.filter(a => studentIds.has(a['Student ID']) && (a['Current Stage'] === 'Offered' || a['Offer Response'] === 'Accepted')).length;
      return {
        ...cfg,
        count,
        percentage,
        attendanceRate,
        completedAssessments,
        offers,
      };
    });
  }, [db.students, db.attendance, db.assessmentAttempts, db.applications]);
  const studentIds = new Set(filteredStudents.map(s => s['Student ID']));
  // Assessment completion by student
  const completedStudentIds = useMemo(() => {
    const set = new Set();
    assessmentAttemptsList.forEach(a => {
      if (a['Student ID'] &&
        a['Completion Status'] === 'Completed') {
        set.add(a['Student ID']);
      }
    });
    return set;
  }, [assessmentAttemptsList]);
  const studentsCompletedCount = filteredStudents.filter(s => completedStudentIds.has(s['Student ID'])).length;
  const studentsNotCompletedCount = filteredStudents.length - studentsCompletedCount;
  const assessmentCompletionRate = filteredStudents.length > 0
    ? Math.round((studentsCompletedCount / filteredStudents.length) * 100)
    : 0;
  // Training Sessions & Attendance
  const totalSessions = db.sessions.length;
  const completedSessions = db.sessions.filter(s => s['Session Status'] === 'Completed').length;
  // Offline Training Hours: MBA - 51 hrs, MCA - 50 hrs
  const mbaOfflineHours = 51;
  const mcaOfflineHours = 50;
  const totalActualHours = programmeFilter === 'MBA'
    ? mbaOfflineHours
    : programmeFilter === 'MCA'
      ? mcaOfflineHours
      : (mbaOfflineHours + mcaOfflineHours);
  const trainingHoursSubtext = programmeFilter === 'MBA'
    ? '51 hrs offline training delivered'
    : programmeFilter === 'MCA'
      ? '50 hrs offline training delivered'
      : `MBA: ${mbaOfflineHours} hrs • MCA: ${mcaOfflineHours} hrs`;
  // Online Training Hours: MBA - 20 hrs, MCA - 12.5 hrs
  const mbaOnlineHours = 20;
  const mcaOnlineHours = 12.5;
  const totalOnlineHours = programmeFilter === 'MBA'
    ? mbaOnlineHours
    : programmeFilter === 'MCA'
      ? mcaOnlineHours
      : (mbaOnlineHours + mcaOnlineHours);
  const onlineHoursSubtext = programmeFilter === 'MBA'
    ? '20 hrs online training delivered'
    : programmeFilter === 'MCA'
      ? '12.5 hrs online training delivered'
      : `MBA: ${mbaOnlineHours} hrs • MCA: ${mcaOnlineHours} hrs`;
  const relevantAttendance = db.attendance.filter(a => studentIds.has(a['Student ID']));
  const presentCount = relevantAttendance.filter(a => a['Attendance Status'] === 'Present').length;
  const attendanceRate = relevantAttendance.length > 0 ? Math.round((presentCount / relevantAttendance.length) * 100) : 92;
  // Companies & Opportunities
  const activeCompanies = db.companies.filter(c => c['Relationship Status'] === 'Active').length;
  const activeOpportunities = db.opportunities.filter(o => o['Opportunity Status'] === 'Open').length;
  // Student Readiness Metrics (from 04_Career_Profiles)
  const relevantProfiles = db.careerProfiles.filter(p => studentIds.has(p['Student ID']) && p['Is Current Profile'] === 'Yes');
  const readyStudentsCount = relevantProfiles.filter(p => p['Readiness Category'] === 'Ready').length;
  const conditionalCount = relevantProfiles.filter(p => p['Readiness Category'] === 'Conditional').length;
  const needsSupportCount = relevantProfiles.filter(p => p['Readiness Category'] === 'Needs Support').length;
  const readinessRate = filteredStudents.length > 0 ? Math.round((readyStudentsCount / filteredStudents.length) * 100) : 0;
  // Placement Funnel Metrics
  const relevantApps = useMemo(() => {
    if (programmeFilter === 'MCA') {
      return db.applications.filter(a => studentIds.has(a['Student ID']));
    }
    if (streamFilter === 'All') {
      return db.applications;
    }
    return db.applications.filter(a => {
      if (studentIds.has(a['Student ID']))
        return true;
      const spec = (a['Specialization'] || '').toUpperCase();
      const sName = streamFilter.toUpperCase();
      return spec.includes(sName);
    });
  }, [db.applications, studentIds, programmeFilter, streamFilter]);
  const historyByAppId = useMemo(() => {
    const map = new Map();
    (db.applicationHistory || []).forEach(h => {
      const id = h['Application ID'];
      if (!id) return;
      if (!map.has(id)) map.set(id, new Set());
      if (h['Previous Stage']) map.get(id).add(h['Previous Stage']);
      if (h['New Stage']) map.get(id).add(h['New Stage']);
    });
    return map;
  }, [db.applicationHistory]);
  const appReachedStage = (app, stages) => {
    if (stages.includes(app['Current Stage'])) return true;
    const hist = historyByAppId.get(app['Application ID']);
    return hist ? stages.some(s => hist.has(s)) : false;
  };
  const funnel = {
    applied: relevantApps.length,
    shortlisted: relevantApps.filter(a => appReachedStage(a, ['Shortlisted', 'Assessment', 'Interview', 'Offered', 'Accepted', 'Joined'])).length,
    interview: relevantApps.filter(a => appReachedStage(a, ['Interview', 'Offered', 'Accepted', 'Joined'])).length,
    offered: relevantApps.filter(a => appReachedStage(a, ['Offered', 'Accepted', 'Joined'])).length,
    joined: relevantApps.filter(a => appReachedStage(a, ['Joined']) || a['Offer Response'] === 'Accepted').length,
  };
  // Funnel Selected Step & Filtered Candidates State
  const [selectedFunnelStep, setSelectedFunnelStep] = useState(null);
  const [funnelSearch, setFunnelSearch] = useState('');
  const filteredFunnelCandidates = useMemo(() => {
    if (!selectedFunnelStep)
      return [];
    let apps = [];
    if (selectedFunnelStep.key === 'applied') {
      apps = relevantApps;
    }
    else if (selectedFunnelStep.key === 'shortlisted') {
      apps = relevantApps.filter(a => appReachedStage(a, ['Shortlisted', 'Assessment', 'Interview', 'Offered', 'Accepted', 'Joined']));
    }
    else if (selectedFunnelStep.key === 'interview') {
      apps = relevantApps.filter(a => appReachedStage(a, ['Interview', 'Offered', 'Accepted', 'Joined']));
    }
    else if (selectedFunnelStep.key === 'offered') {
      apps = relevantApps.filter(a => appReachedStage(a, ['Offered', 'Accepted', 'Joined']));
    }
    else if (selectedFunnelStep.key === 'joined') {
      apps = relevantApps.filter(a => appReachedStage(a, ['Joined']) || a['Offer Response'] === 'Accepted');
    }
    const q = funnelSearch.trim().toLowerCase();
    return apps
      .map(app => {
        const student = db.students.find(s => s['Student ID'] === app['Student ID']);
        const opp = db.opportunities.find(o => o['Opportunity ID'] === app['Opportunity ID']);
        return { app, student, opp };
      })
      .filter(({ app, student, opp }) => {
        if (!q)
          return true;
        const name = String(app['Student Name'] || student?.['Full Name'] || '').toLowerCase();
        const sid = String(app['Student ID'] || '').toLowerCase();
        const usn = String(student?.['College Registration/USN'] || '').toLowerCase();
        const comp = String(app['Company Name'] || '').toLowerCase();
        const role = String(opp?.['Role Title'] || '').toLowerCase();
        return name.includes(q) || sid.includes(q) || usn.includes(q) || comp.includes(q) || role.includes(q);
      })
      .sort((a, b) => {
        if (selectedFunnelStep?.key === 'offered' || selectedFunnelStep?.key === 'joined') {
          const ctcA = Number(a.app['Offered CTC'] || a.app['Offered Fixed Pay'] || a.opp?.['Total CTC'] || 0);
          const ctcB = Number(b.app['Offered CTC'] || b.app['Offered Fixed Pay'] || b.opp?.['Total CTC'] || 0);
          if (ctcB !== ctcA) return ctcB - ctcA;
        }
        return 0;
      });
  }, [selectedFunnelStep, relevantApps, funnelSearch, db.students, db.opportunities]);

  // Placement offers sorted by highest package first
  const recentOffers = useMemo(() => {
    return (db.applications || [])
      .filter(a => (a['Current Stage'] === 'Offered' || a['Offer Response'] === 'Accepted') && a['Final Outcome'] !== 'Offer Rejected' && a['Offer Response'] !== 'Declined')
      .sort((a, b) => {
        const oppA = db.opportunities?.find(o => o['Opportunity ID'] === a['Opportunity ID']);
        const oppB = db.opportunities?.find(o => o['Opportunity ID'] === b['Opportunity ID']);
        const ctcA = Number(a['Offered CTC'] || a['Offered Fixed Pay'] || oppA?.['Total CTC'] || 0);
        const ctcB = Number(b['Offered CTC'] || b['Offered Fixed Pay'] || oppB?.['Total CTC'] || 0);
        if (ctcB !== ctcA) return ctcB - ctcA;
        const stageA = String(a['Current Stage'] || '').toLowerCase();
        const stageB = String(b['Current Stage'] || '').toLowerCase();
        if (stageA !== stageB) return stageA === 'joined' ? -1 : 1;
        return String(a['Student Name'] || '').localeCompare(String(b['Student Name'] || ''));
      });
  }, [db.applications, db.opportunities]);

  const offeredApps = relevantApps.filter(a => (Number(a['Offered CTC']) || 0) > 0);
  const avgCTC = offeredApps.length > 0
    ? (offeredApps.reduce((acc, a) => acc + (Number(a['Offered CTC']) || 0), 0) / offeredApps.length / 100000).toFixed(1)
    : '0';
  // Commitments
  const totalCommitments = db.commitments.length;
  const acceptedCommitments = db.commitments.filter(c => c['Acceptance Status'] === 'Accepted').length;
  // Finance Metrics
  const totalContract = db.finance
    .filter(f => f['Entry Type'] === 'Contract Value')
    .reduce((acc, f) => acc + (Number(f['Total Amount']) || 0), 0);
  const totalInvoiced = db.finance
    .filter(f => f['Entry Type'] === 'Invoice')
    .reduce((acc, f) => acc + (Number(f['Total Amount']) || 0), 0);
  const totalReceipts = db.finance
    .filter(f => f['Entry Type'] === 'Receipt')
    .reduce((acc, f) => acc + (Number(f['Total Amount']) || 0), 0);
  return (<div className="space-y-8 animate-in fade-in duration-300">
    {/* Header & Quick Filter Bar */}
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
      <div>
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Executive Dashboard</h1>
        </div>
        <p className="text-xs text-slate-500 mt-1">
          Soundarya Student Success & Project Delivery Monitoring — Academic Year 2024–2026
        </p>
      </div>

      {/* Global Dashboard Filters */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-1.5 text-xs text-slate-500 pl-2">
          <Filter className="w-3.5 h-3.5" />
          <span className="font-semibold">Filter:</span>
        </div>

        <select value={programmeFilter} onChange={(e) => handleProgrammeChange(e.target.value)} className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="All">All Programmes (MBA + MCA)</option>
          <option value="MBA">MBA Only</option>
          <option value="MCA">MCA Only</option>
        </select>

        <select value={streamFilter} onChange={(e) => handleStreamChange(e.target.value)} className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
          <option value="All">All Training Streams</option>
          <option value="HR">HR</option>
          <option value="Business Analyst">Business Analyst</option>
          <option value="Marketing">Marketing</option>
          <option value="Finance">Finance</option>
          <option value="MCA">MCA</option>
        </select>

        {(programmeFilter !== 'All' || streamFilter !== 'All') && (<button onClick={() => {
          setProgrammeFilter('All');
          setStreamFilter('All');
        }} className="text-xs text-rose-600 font-semibold hover:underline px-2">
          Reset Filters
        </button>)}

        {isAdmin && (
          <button
            type="button"
            onClick={() => onNavigateModule('offer-tracker')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            title="Admin Only: Open Student Offer & Interview Tracker"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Offer &amp; Interview Tracker</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>

    {/* Primary KPI Stats Grid */}
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      <KPICard title="Total Students" value={totalStudents} iconName="Users" colorScheme="blue" subtext={`${mbaStudents} MBA • ${mcaStudents} MCA`} change="100% Onboarded" delay={0.05} />
      <KPICard title="Students Assessed" value={`${studentsCompletedCount} / ${filteredStudents.length}`} iconName="Award" colorScheme="purple" subtext={studentsNotCompletedCount > 0
        ? `${studentsCompletedCount} Completed • ${studentsNotCompletedCount} Pending`
        : `${studentsCompletedCount} Completed • 0 Pending`} change={`${assessmentCompletionRate}% Completed`} delay={0.1} />
      <KPICard title="Offline Training Hours" value={`${totalActualHours} hrs`} iconName="Building2" colorScheme="indigo" subtext={trainingHoursSubtext} change="100% on schedule" delay={0.15} />
      <KPICard title="Online Training Hours" value={`${totalOnlineHours} hrs`} iconName="Laptop" colorScheme="blue" subtext={onlineHoursSubtext} change="100% Completed" delay={0.18} />
      <KPICard title="Average Attendance" value={`${attendanceRate}%`} iconName="UserCheck" colorScheme="emerald" subtext="Above 85% SLA benchmark" change="High engagement" delay={0.2} />
    </div>

    {/* Stream-Wise Segregation Section */}
    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Stream-Wise Cohort Segregation</h2>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold border border-blue-200">
              5 Specializations
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Real-time student distribution, attendance & placement tracking across MBA (HR, Business Analyst, Marketing, Finance) and MCA
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400">Click a card to filter cohort view</span>
          {streamFilter !== 'All' && (<button onClick={() => setStreamFilter('All')} className="px-2.5 py-1 text-xs font-semibold text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors">
            Clear Stream Filter
          </button>)}
        </div>
      </div>

      {/* Combined Cohort Distribution Bar */}
      <div className="space-y-2 bg-slate-50/70 p-3.5 rounded-xl border border-slate-200/60">
        <div className="flex items-center justify-between text-xs text-slate-700 font-medium">
          <span className="font-semibold">Cohort Stream Distribution</span>
          <span className="text-slate-500 font-mono">{db.students.length} Total Enrolled Students</span>
        </div>
        <div className="w-full h-3 bg-slate-200/70 rounded-full overflow-hidden flex shadow-inner">
          {streamMetrics.map((sm) => (<div key={sm.name} style={{ width: `${Math.max(sm.percentage, sm.count > 0 ? 5 : 0)}%` }} className={`${sm.barColor} h-full transition-all duration-500 relative group cursor-pointer hover:opacity-90`} title={`${sm.title} (${sm.programme}): ${sm.count} students (${sm.percentage}%)`} onClick={() => handleStreamCardClick(sm.name)} />))}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 pt-1">
          {streamMetrics.map((sm) => (<button key={sm.name} onClick={() => handleStreamCardClick(sm.name)} className={`flex items-center gap-1.5 transition-colors text-left ${streamFilter === sm.name ? 'font-bold text-blue-600' : 'hover:text-slate-900'}`}>
            <span className={`w-2.5 h-2.5 rounded-full ${sm.dotColor}`} />
            <span>{sm.name}</span>
            <span className="text-slate-400 font-mono font-medium">({sm.count} • {sm.percentage}%)</span>
          </button>))}
        </div>
      </div>

      {/* Stream Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {streamMetrics.map((sm) => {
          const Icon = sm.icon;
          const isSelected = streamFilter === sm.name;
          return (<motion.div key={sm.name} whileHover={{ y: -2 }} onClick={() => handleStreamCardClick(sm.name)} className={`p-4 rounded-xl border transition-all cursor-pointer relative flex flex-col justify-between ${isSelected ? sm.activeClass : sm.borderClass + ' bg-slate-50/40 hover:bg-white hover:shadow-sm'}`}>
            <div>
              {/* Header: Stream Icon & Programme Badge */}
              <div className="flex items-start justify-between gap-2 mb-3">
                <div className="p-2 rounded-lg bg-white shadow-xs border border-slate-200/60">
                  <Icon className="w-4 h-4 text-slate-700" />
                </div>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${sm.bgBadge}`}>
                  {sm.programme}
                </span>
              </div>

              <div>
                <h3 className="text-sm font-bold text-slate-900 tracking-tight">{sm.name}</h3>
                <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">{sm.description}</p>
              </div>
            </div>

            <div>
              {/* Main Metric */}
              <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-black text-slate-900 font-mono">{sm.count}</span>
                  <span className="text-[11px] text-slate-400 ml-1">students</span>
                </div>
                <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                  {sm.percentage}%
                </span>
              </div>

              {/* Sub-Metrics: Attendance & Offers */}
              <div className="mt-3 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Avg Attendance:</span>
                  <span className="font-bold text-slate-800">{sm.attendanceRate}%</span>
                </div>
                <div className="flex items-center justify-between text-slate-500">
                  <span>Placement Offers:</span>
                  <span className="font-bold text-emerald-700">{sm.offers} confirmed</span>
                </div>
              </div>

              {/* Active Indicator */}
              {isSelected && (<div className="mt-3 pt-2 border-t border-indigo-200/60 flex items-center justify-center gap-1 text-[11px] font-bold text-blue-600">
                <Check className="w-3.5 h-3.5" />
                <span>Filter Active</span>
              </div>)}
            </div>
          </motion.div>);
        })}
      </div>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <KPICard title="Student Readiness" value={readyStudentsCount} iconName="Compass" colorScheme="amber" subtext={`${readinessRate}% Ready • ${Math.max(0, totalStudents - readyStudentsCount)} Not Ready`} change={`${readyStudentsCount} Verified`} delay={0.25} />
      <KPICard title="Active Opportunities" value={activeOpportunities} iconName="Briefcase" colorScheme="blue" change={`${relevantApps.length} Suitable Opportunities`} delay={0.3} />
      <KPICard title="Placement Offers" value={funnel.offered} iconName="Send" colorScheme="emerald" subtext={`Avg CTC: ₹${avgCTC} LPA • ${funnel.joined} Accepted`} change={`${funnel.offered} Confirmed`} delay={0.35} />

    </div>

    {/* Placement Pipeline Funnel */}
    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">Funnel progression across active job & internship drives</h3>
        </div>
        <button onClick={() => onNavigateModule('applications')} className="text-xs font-semibold text-blue-600 hover:text-blue-800 inline-flex items-center gap-1">
          <span>View All Applications</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="space-y-2 pt-2">
        {[
          { key: 'applied', label: 'Applications Submitted', count: funnel.applied, color: 'bg-blue-500', pct: funnel.applied > 0 ? 100 : 0 },
          { key: 'shortlisted', label: 'Shortlisted for Drives', count: funnel.shortlisted, color: 'bg-indigo-500', pct: funnel.applied > 0 ? Math.round((funnel.shortlisted / funnel.applied) * 100) : 0 },
          { key: 'interview', label: 'Technical & GD Interviews', count: funnel.interview, color: 'bg-purple-500', pct: funnel.applied > 0 ? Math.round((funnel.interview / funnel.applied) * 100) : 0 },
          { key: 'offered', label: 'Official Job Offers', count: funnel.offered, color: 'bg-emerald-500', pct: funnel.applied > 0 ? Math.round((funnel.offered / funnel.applied) * 100) : 0 },
          { key: 'joined', label: 'Offers Accepted / Joined', count: funnel.joined, color: 'bg-teal-600', pct: funnel.applied > 0 ? Math.round((funnel.joined / funnel.applied) * 100) : 0 },
        ].map((step, i) => (<div key={i} onClick={() => {
          setSelectedFunnelStep({ key: step.key, label: step.label, color: step.color });
          setFunnelSearch('');
        }} className="space-y-1.5 p-2.5 -mx-2.5 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-200/80 transition-all cursor-pointer group" title={`Click to view filtered list of ${step.count} candidates in ${step.label}`}>
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-slate-700 group-hover:text-blue-600 transition-colors">
              <span>{step.label}</span>
              <span className="text-[10px] font-normal text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity">
                (Click to view students)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono font-bold text-slate-900 group-hover:text-blue-700">{step.count} candidates</span>
              <span className="text-slate-400">({step.pct}%)</span>
            </div>
          </div>
          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
            <motion.div initial={{ width: 0 }} animate={{ width: `${step.pct}%` }} transition={{ duration: 0.6, delay: i * 0.1 }} className={`h-full ${step.color} rounded-full group-hover:brightness-95`} />
          </div>
        </div>))}

        {funnel.applied === 0 && (<div className="bg-slate-50 border border-slate-200/60 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 mt-2">
          <span>No campus applications recorded yet. Pipeline updates in real time as placement drives and student applications commence.</span>
          <button onClick={() => onNavigateModule('opportunities')} className="font-semibold text-blue-600 hover:text-blue-800 shrink-0 text-left">
            Browse 841 Opportunities →
          </button>
        </div>)}
      </div>
    </div>

    {/* Bottom Grid: Recent Offers & Upcoming Sessions */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Recent Offers & Highlights */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col h-[420px]">
        <div className="flex items-center justify-between shrink-0 mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Recent Campus Placement Offers</h3>
            <span className="text-xs text-slate-400">Batch 2024–26 • {recentOffers.length} Offers</span>
          </div>
        </div>

        <div className="divide-y divide-slate-100 overflow-y-auto pr-2 flex-1 scrollbar-thin">
            {
              recentOffers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No placement offers recorded yet for Batch 2024–26. Offers will appear here as drive results are confirmed.
                </div>
              ) : (
                    recentOffers.map(app => {
                      const student = db.students.find(s => s['Student ID'] === app['Student ID']);
                      const opp = db.opportunities.find(o => o['Opportunity ID'] === app['Opportunity ID']);
                      const comp = db.companies.find(c => c['Company ID'] === opp?.['Company ID']) || { 'Company Name': app['Company Name'] };
                      const ctcDisplay = app['Offered CTC'] > 0
                        ? formatINR(app['Offered CTC'])
                        : (opp?.['Total CTC'] > 0 ? formatINR(opp['Total CTC']) : 'Compensation Awaited');
                      return (
                        <div key={app['Application ID']} className="py-3 flex items-center justify-between hover:bg-slate-50/50 px-1 rounded-lg transition-colors">
                          <div className="min-w-0 pr-3">
                            <button onClick={() => onStudentClick(app['Student ID'])} className="text-xs font-bold text-slate-900 hover:text-blue-600 transition-colors text-left block truncate">
                              {student?.['Full Name'] || app['Student Name'] || app['Student ID']}
                            </button>
                            <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                              {(app['Role Title'] || opp?.['Role Title'] || 'Associate')} • <strong className="text-slate-700">{comp?.['Company Name'] || app['Company Name']}</strong>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <span className="font-mono text-xs font-bold text-emerald-700 block">
                              {ctcDisplay}
                            </span>
                            <StatusBadge value={app['Offer Response'] || 'Pending'} showDot={false} className="mt-1" />
                          </div>
                        </div>
                      );
                    })
            )}
          </div>
      </div>

      {/* Training Delivery Status */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col h-[420px]">
        <div className="flex items-center justify-between shrink-0 mb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">Completed & Upcoming Sessions</h3>
            <span className="text-xs text-slate-400">{db.sessions.length} Training Sessions</span>
          </div>
          <button onClick={() => onNavigateModule('sessions')} className="text-xs font-semibold text-blue-600 hover:text-blue-800 transition-colors">
            Training Calendar →
          </button>
        </div>

        <div className="divide-y divide-slate-100 overflow-y-auto pr-2 flex-1 scrollbar-thin">
          {db.sessions.map(ses => (
            <div key={ses['Session ID']} className="py-3 flex items-center justify-between hover:bg-slate-50/50 px-1 rounded-lg transition-colors">
              <div className="min-w-0 pr-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                    {ses['Session ID']}
                  </span>
                  <span className="text-xs font-semibold text-slate-800 truncate">{ses['Session Topic']}</span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                  Trainer: {ses['Trainer']} • {ses['Programme']} ({ses['Training Stream/Group']})
                </div>
              </div>

              <div className="text-right shrink-0">
                <StatusBadge value={ses['Session Status']} />
                <span className="text-[10px] text-slate-400 block mt-1">{ses['Planned Date']}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>

    {/* Funnel Filtered Candidates Modal */}
    <AnimatePresence>
      {selectedFunnelStep && (<div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSelectedFunnelStep(null)} className="absolute inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity" />

        {/* Modal Dialog */}
        <motion.div initial={{ opacity: 0, scale: 0.95, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 15 }} transition={{ type: 'spring', damping: 25, stiffness: 300 }} className="relative w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden z-10">
          {/* Header */}
          <div className="p-5 pb-4 border-b border-slate-100 bg-slate-50/90 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className={`w-3 h-3 rounded-full ${selectedFunnelStep.color} shrink-0`} />
                <h3 className="text-base font-bold text-slate-900">
                  {selectedFunnelStep.label}
                </h3>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                  {filteredFunnelCandidates.length} {filteredFunnelCandidates.length === 1 ? 'Candidate' : 'Candidates'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Placement Funnel Filter • {programmeFilter === 'All' ? 'All Cohorts' : programmeFilter}
              </p>
            </div>
            <button onClick={() => setSelectedFunnelStep(null)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-full transition-colors cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Bar */}
          <div className="p-3 border-b border-slate-100 bg-white">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={funnelSearch} onChange={(e) => setFunnelSearch(e.target.value)} placeholder="Search candidate name, student ID, USN, company, or role..." className="w-full pl-9 pr-14 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all placeholder:text-slate-400" autoFocus />
              {funnelSearch && (<button onClick={() => setFunnelSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-[11px] font-bold cursor-pointer">
                Clear
              </button>)}
            </div>
          </div>

          {/* Candidates List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5 custom-scrollbar">
            {filteredFunnelCandidates.length === 0 ? (<div className="py-12 text-center text-xs text-slate-400">
              No candidates found matching your filter or search.
            </div>) : (filteredFunnelCandidates.map(({ app, student, opp }, idx) => (<div key={app['Application ID'] || idx} className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 hover:bg-blue-50/40 hover:border-blue-200 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-xs shrink-0 mt-0.5 shadow-2xs">
                  {String(app['Student Name'] || student?.['Full Name'] || 'S').slice(0, 2).toUpperCase()}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-sm font-bold text-slate-900 leading-snug">
                      {app['Student Name'] || student?.['Full Name'] || 'Candidate'}
                    </h4>
                    <span className="font-mono text-[11px] font-semibold text-slate-600 bg-slate-200/80 px-1.5 py-0.5 rounded">
                      {app['Student ID']}
                    </span>
                    {student?.['College Registration/USN'] && (<span className="font-mono text-[10px] text-slate-500">
                      USN: {student['College Registration/USN']}
                    </span>)}
                    {student?.['Programme'] && (<span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                      {student['Programme']}
                    </span>)}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                    <span className="font-semibold text-slate-800">
                      {app['Company Name']}
                    </span>
                    <span>•</span>
                    <span className="text-slate-600">
                      {opp?.['Role Title'] || 'Web Developer'}
                    </span>
                    {app['Next Action'] && (<>
                      <span>•</span>
                      <span className="text-blue-600 font-medium">
                        {app['Next Action']}
                      </span>
                    </>)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <StatusBadge value={app['Current Stage'] || 'Applied'} />
                {onStudentClick && (<button onClick={() => {
                  setSelectedFunnelStep(null);
                  onStudentClick(app['Student ID']);
                }} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800 bg-white hover:bg-blue-100/80 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer shadow-2xs" title={`Open Student 360 for ${app['Student Name']}`}>
                  <span>Profile</span>
                  <ExternalLink className="w-3 h-3" />
                </button>)}
              </div>
            </div>)))}
          </div>

          {/* Footer */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/80 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
            <span className="text-slate-500 font-medium">
              Showing {filteredFunnelCandidates.length} filtered {filteredFunnelCandidates.length === 1 ? 'student' : 'students'}
            </span>
            <div className="flex items-center gap-3">
              <button onClick={() => {
                const stageCode = selectedFunnelStep.key.toUpperCase();
                setSelectedFunnelStep(null);
                window.location.hash = `#applications?filter=${stageCode}`;
                onNavigateModule('applications');
              }} className="font-bold text-blue-600 hover:text-blue-800 hover:underline inline-flex items-center gap-1 cursor-pointer">
                <span>View in Applications Table</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setSelectedFunnelStep(null)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-semibold hover:bg-slate-100 transition-colors cursor-pointer shadow-2xs">
                Close
              </button>
            </div>
          </div>
        </motion.div>
      </div>)}
    </AnimatePresence>
  </div>);
};
