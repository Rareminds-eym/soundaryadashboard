import React, { useMemo, useState } from 'react';
import { Search, Download, Shield, ExternalLink } from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatINR } from '@/utils/formatters';
import { normalizeStreamName } from '@/services/dataService';

export const AdminOfferInterviewTracker = ({
  students = [],
  applications = [],
  opportunities = [],
  applicationHistory = [],
  onStudentClick,
  subtitle = 'Batch 2024–26 • Student-level Offer Status & Interviews Attended',
}) => {
  const [trackerFilter, setTrackerFilter] = useState('ALL');
  const [trackerSearch, setTrackerSearch] = useState('');
  const [programmeFilter, setProgrammeFilter] = useState('All');
  const [streamFilter, setStreamFilter] = useState('All');

  const historyByAppId = useMemo(() => {
    const map = new Map();
    (applicationHistory || []).forEach(h => {
      const id = h['Application ID'];
      if (!id) return;
      if (!map.has(id)) map.set(id, new Set());
      if (h['Previous Stage']) map.get(id).add(h['Previous Stage']);
      if (h['New Stage']) map.get(id).add(h['New Stage']);
    });
    return map;
  }, [applicationHistory]);

  const appReachedStage = (app, stages) => {
    if (stages.includes(app['Current Stage'])) return true;
    const hist = historyByAppId.get(app['Application ID']);
    return hist ? stages.some(s => hist.has(s)) : false;
  };

  const rows = useMemo(() => {
    const oppMap = new Map((opportunities || []).map(o => [o['Opportunity ID'], o]));
    const appsByStudent = new Map();
    (applications || []).forEach(a => {
      const sid = a['Student ID'];
      if (!sid) return;
      if (!appsByStudent.has(sid)) appsByStudent.set(sid, []);
      appsByStudent.get(sid).push(a);
    });

    return (students || []).map(st => {
      const sid = st['Student ID'];
      const apps = appsByStudent.get(sid) || [];
      const interviewApps = apps.filter(a => appReachedStage(a, ['Interview', 'Offered', 'Accepted', 'Joined']));
      const interviewCompanies = Array.from(
        new Set(interviewApps.map(a => a['Company Name'] || oppMap.get(a['Opportunity ID'])?.['Company Name']).filter(Boolean))
      );
      const offeredApps = apps.filter(
        a =>
          ['Offered', 'Accepted', 'Joined'].includes(a['Current Stage']) ||
          ['Joined', 'Offer Extended'].includes(a['Final Outcome'])
      );
      const isOffered = offeredApps.length > 0;
      const bestOffer =
        offeredApps.find(a => a['Current Stage'] === 'Joined' || a['Final Outcome'] === 'Joined') ||
        offeredApps[0] ||
        null;
      const bestOpp = bestOffer ? oppMap.get(bestOffer['Opportunity ID']) : null;
      const offerCompany = bestOffer ? (bestOffer['Company Name'] || bestOpp?.['Company Name'] || '') : '';
      const offerRole = bestOffer ? (bestOffer['Role Title'] || bestOpp?.['Role Title'] || '') : '';
      const offerStage = bestOffer
        ? (bestOffer['Current Stage'] === 'Joined' || bestOffer['Final Outcome'] === 'Joined' ? 'Joined' : 'Offered')
        : 'Not Offered';
      const offerCtc = bestOffer
        ? (Number(bestOffer['Offered CTC']) > 0 ? Number(bestOffer['Offered CTC']) : (Number(bestOpp?.['Total CTC']) > 0 ? Number(bestOpp['Total CTC']) : 0))
        : 0;

      let furthestStage = 'No Applications Yet';
      if (apps.length > 0) {
        if (interviewApps.length > 0) furthestStage = 'Interview';
        else if (apps.some(a => appReachedStage(a, ['Shortlisted', 'Assessment']))) furthestStage = 'Shortlisted';
        else if (apps.some(a => a['Current Stage'] === 'Applied')) furthestStage = 'Applied';
        else if (apps.some(a => a['Current Stage'] === 'Position Hold')) furthestStage = 'Position Hold';
        else if (apps.some(a => a['Current Stage'] === 'Withdrawn')) furthestStage = 'Withdrawn';
        else if (apps.some(a => a['Current Stage'] === 'Rejected')) furthestStage = 'Rejected';
        else furthestStage = apps[0]['Current Stage'] || 'Applied';
      }

      const stream = normalizeStreamName(st['Assigned Training Stream'], st.Programme, st['Primary Specialisation']);
      const placementInterest = String(st['Placement Interest'] || 'Seeking Placement').trim();
      const placementInterestLower = placementInterest.toLowerCase();
      const remarks = String(st['Remarks'] || '').trim();
      const isNotSeeking = ['not seeking', 'not interested', 'opted out'].includes(placementInterestLower);
      const isPlacedByStudentStatus = placementInterestLower === 'successfully placed';
      const isOfferedNotAccepted = placementInterestLower === 'offered not accepted';
      const effectiveOffered = isOffered || isPlacedByStudentStatus || isOfferedNotAccepted;
      const finalOfferStage = isOffered
        ? offerStage
        : isPlacedByStudentStatus
          ? 'Successfully Placed'
          : isOfferedNotAccepted
            ? 'Offered Not Accepted'
            : isNotSeeking
              ? 'Not Interested'
              : 'Not Offered';
      return {
        studentId: sid,
        name: st['Full Name'] || sid,
        programme: st.Programme || '',
        stream,
        placementInterest,
        remarks,
        isNotSeeking,
        totalApps: apps.length,
        interviewsCount: interviewApps.length,
        interviewCompanies,
        isOffered: effectiveOffered,
        offerStage: finalOfferStage,
        offerCompany,
        offerRole,
        offerCtc,
        furthestStage,
      };
    });
  }, [students, applications, opportunities, historyByAppId]);

  const programmeOptions = useMemo(() => {
    const set = new Set(rows.map(r => r.programme).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [rows]);

  const streamOptions = useMemo(() => {
    const base = programmeFilter === 'All' ? rows : rows.filter(r => r.programme === programmeFilter);
    const set = new Set(base.map(r => r.stream).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [rows, programmeFilter]);

  const cohortRows = useMemo(() => {
    return rows.filter(r => {
      const matchProg = programmeFilter === 'All' || r.programme === programmeFilter;
      const matchStream = streamFilter === 'All' || r.stream === streamFilter;
      return matchProg && matchStream;
    });
  }, [rows, programmeFilter, streamFilter]);

  const stats = useMemo(() => {
    const offeredCount = cohortRows.filter(r => r.isOffered).length;
    const joinedCount = cohortRows.filter(r => r.offerStage === 'Joined' || r.offerStage === 'Successfully Placed').length;
    const notSeekingCount = cohortRows.filter(r => !r.isOffered && r.isNotSeeking).length;
    const notOfferedCount = cohortRows.filter(r => !r.isOffered && !r.isNotSeeking).length;
    const interviewedStudentsCount = cohortRows.filter(r => r.interviewsCount > 0).length;
    const noInterviewStudentsCount = cohortRows.length - interviewedStudentsCount;
    const totalInterviewsAttended = cohortRows.reduce((sum, r) => sum + r.interviewsCount, 0);
    return { offeredCount, joinedCount, notOfferedCount, notSeekingCount, interviewedStudentsCount, noInterviewStudentsCount, totalInterviewsAttended };
  }, [cohortRows]);

  const filteredRows = useMemo(() => {
    let list = cohortRows;
    if (trackerFilter === 'OFFERED') list = list.filter(r => r.isOffered);
    else if (trackerFilter === 'JOINED') list = list.filter(r => r.offerStage === 'Joined' || r.offerStage === 'Successfully Placed');
    else if (trackerFilter === 'NOT_OFFERED') list = list.filter(r => !r.isOffered && !r.isNotSeeking);
    else if (trackerFilter === 'NOT_SEEKING') list = list.filter(r => r.isNotSeeking);
    else if (trackerFilter === 'INTERVIEWED') list = list.filter(r => r.interviewsCount > 0);
    else if (trackerFilter === 'NO_INTERVIEW') list = list.filter(r => r.interviewsCount === 0);

    const q = trackerSearch.trim().toLowerCase();
    if (q) {
      list = list.filter(
        r =>
          r.name.toLowerCase().includes(q) ||
          r.studentId.toLowerCase().includes(q) ||
          r.stream.toLowerCase().includes(q) ||
          r.offerCompany.toLowerCase().includes(q) ||
          r.interviewCompanies.some(c => c.toLowerCase().includes(q))
      );
    }
    return [...list].sort((a, b) => Number(b.isOffered) - Number(a.isOffered) || b.interviewsCount - a.interviewsCount);
  }, [cohortRows, trackerFilter, trackerSearch]);

  const handleExportExcel = () => {
    const exportData = filteredRows.map(r => ({
      'Student ID / USN': r.studentId,
      'Student Name': r.name,
      Programme: r.programme,
      Stream: r.stream,
      'Placement Interest': r.placementInterest,
      Applications: r.totalApps,
      'Interviews Attended': r.interviewsCount,
      'Interviewed Companies': r.interviewCompanies.join(', ') || '—',
      'Offer Status': r.offerStage,
      'Offered Company': r.offerCompany || '—',
      'Offered Role': r.offerRole || '—',
      'Offered CTC': r.offerCtc > 0 ? r.offerCtc : '—',
      'Furthest Stage': r.isOffered ? r.offerStage : r.furthestStage,
    }));
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(exportData);
    XLSX.utils.book_append_sheet(wb, ws, 'Offer_Interview_Tracker');
    XLSX.writeFile(wb, 'Student_Offer_Interview_Tracker.xlsx');
  };

  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-bold text-slate-900">Admin Student Offer &amp; Interview Tracker</h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-bold uppercase tracking-wider">
              <Shield className="w-3 h-3" />
              Admin Only
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={programmeFilter}
            onChange={(e) => {
              const nextProg = e.target.value;
              setProgrammeFilter(nextProg);
              if (nextProg !== 'All') {
                setStreamFilter('All');
              }
            }}
            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            title="Filter by Course / Programme"
          >
            {programmeOptions.map(prog => (
              <option key={prog} value={prog}>
                {prog === 'All' ? 'All Courses (MBA + MCA)' : prog}
              </option>
            ))}
          </select>
          <select
            value={streamFilter}
            onChange={(e) => setStreamFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            title="Filter by Stream"
          >
            {streamOptions.map(st => (
              <option key={st} value={st}>
                {st === 'All' ? 'All Streams' : st}
              </option>
            ))}
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={trackerSearch}
              onChange={(e) => setTrackerSearch(e.target.value)}
              placeholder="Search student, USN, stream, company..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:bg-white w-60"
            />
          </div>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80">
          <div className="text-[11px] font-semibold text-teal-700">Joined Students</div>
          <div className="text-xl font-bold text-teal-900 mt-0.5">{stats.joinedCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
          <div className="text-[11px] font-semibold text-emerald-700">Offered Students</div>
          <div className="text-xl font-bold text-emerald-900 mt-0.5">{stats.offeredCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80">
          <div className="text-[11px] font-semibold text-amber-700">Not Offered (Seeking)</div>
          <div className="text-xl font-bold text-amber-900 mt-0.5">{stats.notOfferedCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80">
          <div className="text-[11px] font-semibold text-rose-700">Not Interested</div>
          <div className="text-xl font-bold text-rose-900 mt-0.5">{stats.notSeekingCount}</div>
        </div>
        <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200/80">
          <div className="text-[11px] font-semibold text-indigo-700">Attended Interviews</div>
          <div className="text-xl font-bold text-indigo-900 mt-0.5">
            {stats.interviewedStudentsCount} <span className="text-xs font-medium text-indigo-600">Students</span>
          </div>
        </div>
        <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80">
          <div className="text-[11px] font-semibold text-blue-700">Total Interviews Attended</div>
          <div className="text-xl font-bold text-blue-900 mt-0.5">{stats.totalInterviewsAttended}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'ALL', label: `All (${cohortRows.length})` },
          { id: 'JOINED', label: `Joined (${stats.joinedCount})` },
          { id: 'OFFERED', label: `Offered (${stats.offeredCount})` },
          { id: 'NOT_OFFERED', label: `Not Offered (${stats.notOfferedCount})` },
          { id: 'NOT_SEEKING', label: `Not Interested (${stats.notSeekingCount})` },
          { id: 'INTERVIEWED', label: `Attended Interview (${stats.interviewedStudentsCount})` },
          { id: 'NO_INTERVIEW', label: `0 Interviews (${stats.noInterviewStudentsCount})` },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTrackerFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
              trackerFilter === tab.id
                ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto max-h-[520px] overflow-y-auto border border-slate-200/80 rounded-xl">
        <table className="w-full text-left border-collapse">
          <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-2.5 px-3">Student Name &amp; USN</th>
              <th className="py-2.5 px-3">Programme &amp; Stream</th>
              <th className="py-2.5 px-3 text-center">Apps</th>
              <th className="py-2.5 px-3">Interviews Attended</th>
              <th className="py-2.5 px-3">Offer Status</th>
              <th className="py-2.5 px-3">Offered Company / Furthest Stage</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-slate-400">
                  No matching students found.
                </td>
              </tr>
            ) : (
              filteredRows.map(row => (
                <tr key={row.studentId} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-2.5 px-3">
                    <button
                      type="button"
                      onClick={() => onStudentClick && onStudentClick(row.studentId)}
                      className="font-bold text-slate-900 hover:text-blue-600 text-left block cursor-pointer"
                    >
                      {row.name}
                    </button>
                    <span className="font-mono text-[10px] text-slate-400">{row.studentId}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600">
                    <span className="font-semibold text-slate-800">{row.programme}</span> • {row.stream}
                  </td>
                  <td className="py-2.5 px-3 text-center font-mono font-semibold text-slate-700">{row.totalApps}</td>
                  <td className="py-2.5 px-3">
                    <div className="flex flex-col gap-0.5">
                      <span
                        className={`inline-flex items-center w-fit px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                          row.interviewsCount > 0
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}
                      >
                        {row.interviewsCount} {row.interviewsCount === 1 ? 'Interview' : 'Interviews'}
                      </span>
                      {row.interviewCompanies.length > 0 && (
                        <span className="text-[10px] text-slate-500 truncate max-w-[180px]" title={row.interviewCompanies.join(', ')}>
                          {row.interviewCompanies.join(', ')}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        row.offerStage === 'Joined' || row.offerStage === 'Successfully Placed'
                          ? 'bg-teal-50 text-teal-800 border-teal-200'
                          : row.offerStage === 'Offered'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : row.offerStage === 'Offered Not Accepted'
                              ? 'bg-orange-50 text-orange-800 border-orange-200'
                              : row.offerStage === 'Not Interested'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {row.offerStage}
                    </span>
                  </td>
                  <td className="py-2.5 px-3">
                    {row.isOffered ? (
                      <div>
                        <div className="font-semibold text-slate-800">{row.offerCompany || row.offerStage}</div>
                        <div className="text-[10px] text-slate-500">
                          {row.offerRole || (row.remarks ? row.remarks : 'Marked on Student Profile')}
                          {row.offerCtc > 0 ? ` • ${formatINR(row.offerCtc)}` : ''}
                        </div>
                      </div>
                    ) : row.isNotSeeking ? (
                      <span className="text-[11px] text-rose-600 font-medium">
                        {row.remarks ? row.remarks : 'Opted Out of Placement'}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-500">
                        Furthest: <strong className="text-slate-700">{row.furthestStage}</strong>
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => onStudentClick && onStudentClick(row.studentId)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                    >
                      <span>360</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
