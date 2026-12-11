import React, { useState, useMemo } from 'react';
import { ChevronUp, ChevronDown, ChevronsUpDown, ExternalLink, Eye, ChevronLeft, ChevronRight, Pencil, Trash2, FileSearch } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { formatINR } from '@/utils/formatters';
export const DataTable = ({ columns, visibleColumns, data, primaryKey, defaultSortKey, defaultSortDirection = 'asc', allStudents = [], allOpportunities = [], onRowClick, onStudentClick, onRelatedClick, onEditRow, onDeleteRow, onFilePreview, onQuickStageChange, selectedIds = [], onSelectionChange, }) => {
    // Sort State
    const [sortKey, setSortKey] = useState(defaultSortKey !== undefined ? defaultSortKey : primaryKey);
    const [sortDirection, setSortDirection] = useState(defaultSortDirection);
    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);

    // Sync sort state when defaultSortKey or primaryKey changes
    React.useEffect(() => {
        setSortKey(defaultSortKey !== undefined ? defaultSortKey : primaryKey);
        setSortDirection(defaultSortDirection);
        setCurrentPage(1);
    }, [primaryKey, defaultSortKey, defaultSortDirection]);
    // Active visible column objects in original order (with fallback if stale)
    const activeCols = useMemo(() => {
        const matched = columns.filter(c => visibleColumns.includes(c.key));
        if (matched.length === 0 && columns.length > 0) {
            return columns.slice(0, Math.min(columns.length, 9));
        }
        return matched;
    }, [columns, visibleColumns]);
    // Handle Sort Toggle
    const handleSort = (key) => {
        if (sortKey === key) {
            setSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'));
        }
        else {
            setSortKey(key);
            setSortDirection(key.toLowerCase().includes('ctc') || key.toLowerCase().includes('score') || key.toLowerCase().includes('pay') ? 'desc' : 'asc');
        }
    };
    // Sorted Data
    const sortedData = useMemo(() => {
        if (!sortKey)
            return data;
        return [...data].sort((a, b) => {
            const valA = a[sortKey];
            const valB = b[sortKey];
            if (valA === undefined || valA === null)
                return 1;
            if (valB === undefined || valB === null)
                return -1;

            // Custom recruitment pipeline sorting when sorting by Current Stage
            if (sortKey === 'Current Stage') {
                const stagePriority = {
                    'joined': 1,
                    'offered': 1,
                    'accepted': 1,
                    'shortlisted': 3,
                    'interview': 4,
                    'applied': 5,
                    'screening': 5,
                    'on hold': 6,
                    'rejected': 7,
                    'withdrawn': 7
                };
                const getPriority = (rec) => {
                    if (rec['Offer Response'] === 'Declined' || rec['Final Outcome'] === 'Offer Rejected') {
                        return 7;
                    }
                    const stage = String(rec['Current Stage'] || '').trim().toLowerCase();
                    return stagePriority[stage] ?? 99;
                };
                const pA = getPriority(a);
                const pB = getPriority(b);
                if (pA !== pB) {
                    return sortDirection === 'asc' ? pA - pB : pB - pA;
                }
                // Highest package first
                const ctcA = Number(a['Offered CTC'] || a['Offered Fixed Pay'] || 0);
                const ctcB = Number(b['Offered CTC'] || b['Offered Fixed Pay'] || 0);
                if (ctcA !== ctcB) {
                    return sortDirection === 'asc' ? ctcB - ctcA : ctcA - ctcB;
                }
                // If package is equal, Joined comes before Offered
                const subPriority = { 'joined': 1, 'accepted': 2, 'offered': 3 };
                const subA = subPriority[String(valA).trim().toLowerCase()] ?? 99;
                const subB = subPriority[String(valB).trim().toLowerCase()] ?? 99;
                if (subA !== subB) {
                    return sortDirection === 'asc' ? subA - subB : subB - subA;
                }
                return String(a['Student Name'] || a[primaryKey] || '').localeCompare(String(b['Student Name'] || b[primaryKey] || ''));
            }

            if (typeof valA === 'number' && typeof valB === 'number') {
                return sortDirection === 'asc' ? valA - valB : valB - valA;
            }
            const strA = String(valA).toLowerCase();
            const strB = String(valB).toLowerCase();
            if (strA < strB)
                return sortDirection === 'asc' ? -1 : 1;
            if (strA > strB)
                return sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }, [data, sortKey, sortDirection]);
    // Paginated Data
    const totalPages = Math.ceil(sortedData.length / pageSize) || 1;
    const paginatedData = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return sortedData.slice(start, start + pageSize);
    }, [sortedData, currentPage, pageSize]);
    // Reset page when data length changes
    React.useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(1);
        }
    }, [totalPages, currentPage]);
    // Cell Content Renderer
    const renderCellContent = (record, col) => {
        const rawVal = record[col.key];
        // Empty / null handling
        if (rawVal === undefined || rawVal === null || rawVal === '') {
            return <span className="text-slate-300 font-mono text-xs">—</span>;
        }
        // Student ID Link -> Opens Student 360 with Student Name display
        if (col.key === 'Student ID') {
            const studentObj = allStudents?.find(s => s['Student ID'] === rawVal || s['College Registration/USN'] === rawVal);
            const studentName = studentObj ? (studentObj['Full Name'] || studentObj['Student Name']) : (record['Full Name'] || record['Student Name']);
            return (<div className="flex flex-col text-left py-0.5 min-w-[140px]">
          {studentName && (<span className="text-xs font-bold text-slate-900 leading-tight">
              {studentName}
            </span>)}
          {onStudentClick ? (<button onClick={(e) => {
                        e.stopPropagation();
                        onStudentClick(rawVal);
                    }} className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-blue-600 hover:text-blue-800 hover:underline mt-0.5" title={`View 360 Profile for ${studentName || rawVal}`}>
              <span>{rawVal}</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70"/>
            </button>) : (<span className="font-mono text-[11px] text-slate-500 mt-0.5">{rawVal}</span>)}
        </div>);
        }
        // Primary Key Styling
        if (col.isPrimary) {
            return (<span className="font-mono text-xs font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded">
          {rawVal}
        </span>);
        }
        // Opportunity ID Link -> Displays Company Name and links to opportunity
        if (col.key === 'Opportunity ID') {
            let compName = String(record['Company Name'] || record['Company'] || '');
            let roleTitle = String(record['Role Title'] || record['Role'] || '');
            if ((!compName || !roleTitle) && allOpportunities) {
                const opp = allOpportunities.find(o => o['Opportunity ID'] === rawVal);
                if (opp) {
                    if (!compName) compName = opp['Company Name'] || '';
                    if (!roleTitle) roleTitle = opp['Role Title'] || opp['Role'] || '';
                }
            }
            if (compName.toLowerCase() === 'radall')
                compName = 'Radiall';
            const displayOppId = String(rawVal).replace(/RADALL/g, 'RADIALL');
            return (<div className="flex flex-col text-left py-0.5 min-w-[140px]">
          {compName && (<span className="text-xs font-bold text-slate-900 leading-tight">
              {compName}
            </span>)}
          {roleTitle && (<span className="text-[11px] font-medium text-slate-600 leading-tight mt-0.5">
              {roleTitle}
            </span>)}
          {onRelatedClick ? (<button onClick={(e) => {
                        e.stopPropagation();
                        onRelatedClick('opportunities', displayOppId);
                    }} className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline mt-0.5 group/opp cursor-pointer" title={`View Opportunity Details (${displayOppId})`}>
              <span>{displayOppId}</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-60 group-hover/opp:opacity-100"/>
            </button>) : (<span className="font-mono text-[10px] text-slate-500 mt-0.5">{displayOppId}</span>)}
        </div>);
        }
        // Foreign Key Link -> Opens related module
        if (col.isForeignKey && col.targetModule && onRelatedClick) {
            return (<button onClick={(e) => {
                    e.stopPropagation();
                    onRelatedClick(col.targetModule, rawVal);
                }} className="inline-flex items-center gap-1 font-mono text-xs font-medium text-indigo-600 hover:text-indigo-800 hover:underline bg-indigo-50/60 px-1.5 py-0.5 rounded transition-colors" title={`Go to ${col.targetModule} (${rawVal})`}>
          <span>{rawVal}</span>
          <ExternalLink className="w-2.5 h-2.5 opacity-60"/>
        </button>);
        }
        // Mapped Stream Badges
        if (col.key === 'Mapped Stream') {
            const streams = String(rawVal).split(',').map(s => s.trim()).filter(Boolean);
            const getStreamBadgeStyle = (streamName) => {
                const s = streamName.toUpperCase();
                if (s.includes('FINANCE'))
                    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
                if (s.includes('MARKET'))
                    return 'bg-rose-50 text-rose-700 border-rose-200';
                if (s.includes('HR'))
                    return 'bg-blue-50 text-blue-700 border-blue-200';
                if (s.includes('ANALY') || s.includes('BUSINESS'))
                    return 'bg-amber-50 text-amber-700 border-amber-200';
                if (s.includes('MCA') || s.includes('TECH'))
                    return 'bg-purple-50 text-purple-700 border-purple-200';
                return 'bg-slate-50 text-slate-700 border-slate-200';
            };
            return (<div className="flex flex-wrap items-center gap-1 min-w-[160px]">
          {streams.map((stream, idx) => (<span key={idx} className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${getStreamBadgeStyle(stream)}`}>
              {stream}
            </span>))}
        </div>);
        }
        // Job Role Tag / Badges
        if (col.key === 'Job Role' || col.key === 'Role') {
            const roles = String(rawVal).split(',').map(r => r.trim()).filter(Boolean);
            return (<div className="flex flex-wrap items-center gap-1.5 min-w-[180px]">
          {roles.map((role, idx) => (<span key={idx} className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 border border-slate-200/90 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0"/>
              <span>{role}</span>
            </span>))}
        </div>);
        }
        // Quick Inline Stage Dropdown (for SIMS Application Current Stage)
        if (col.key === 'Current Stage' && onQuickStageChange) {
            const currentStage = String(rawVal || 'Applied');
            const stageColors = {
                Joined: 'bg-teal-50 text-teal-800 border-teal-200',
                Offered: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                Accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                Shortlisted: 'bg-blue-50 text-blue-800 border-blue-200',
                Interview: 'bg-indigo-50 text-indigo-800 border-indigo-200',
                Applied: 'bg-slate-100 text-slate-700 border-slate-200',
                'On Hold': 'bg-amber-50 text-amber-800 border-amber-200',
                'Position Hold': 'bg-amber-50 text-amber-800 border-amber-200',
                Withdrawn: 'bg-orange-50 text-orange-800 border-orange-200',
                Rejected: 'bg-rose-50 text-rose-800 border-rose-200',
            };
            const stageOptions = ['Applied', 'Shortlisted', 'Interview', 'Offered', 'Joined', 'On Hold', 'Position Hold', 'Withdrawn', 'Rejected'];
            if (!stageOptions.includes(currentStage)) stageOptions.unshift(currentStage);
            return (<select value={currentStage} onClick={(e) => e.stopPropagation()} onChange={(e) => {
                e.stopPropagation();
                onQuickStageChange(record, e.target.value);
            }} className={`text-[11px] font-semibold px-2 py-1 rounded-full border cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${stageColors[currentStage] || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                {stageOptions.map(st => (<option key={st} value={st}>{st}</option>))}
              </select>);
        }
        // Status / Enum Badge
        if (col.type === 'enum' || col.options) {
            return <StatusBadge value={String(rawVal)}/>;
        }
        // Currency Formatting
        if (col.type === 'currency') {
            if (!rawVal || Number(rawVal) === 0) {
                return <span className="text-slate-300 font-mono text-xs">—</span>;
            }
            if (col.key === 'Offered CTC') {
                return (<span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200/80">
                  {formatINR(rawVal)}
                </span>);
            }
            return (<span className="font-mono text-xs font-semibold text-slate-900">
              {formatINR(rawVal)}
            </span>);
        }
        // JD Column: Link to external JD or open Opportunity Details drawer
        if (col.key === 'JD' || col.key === 'JD URL' || col.key === 'JD Link') {
            const compId = record['Company ID'];
            const matchingOpps = compId && allOpportunities ? allOpportunities.filter((o) => o['Company ID'] === compId) : [];
            if (matchingOpps.length > 1) {
                return (<button type="button" onClick={(e) => {
                        e.stopPropagation();
                        if (onRowClick) {
                            onRowClick(record);
                        }
                        else if (onRelatedClick) {
                            onRelatedClick('opportunities', compId);
                        }
                    }} className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200/90 rounded-md transition-all shadow-2xs group cursor-pointer" title={`Multiple Openings: ${matchingOpps.map((o) => o['Role Title']).join(' • ')}`}>
            <span>View JDs ({matchingOpps.length} Roles)</span>
            <ExternalLink className="w-3 h-3 opacity-70 group-hover:opacity-100"/>
          </button>);
            }
            let jdValue = rawVal;
            if (!jdValue && matchingOpps.length === 1) {
                jdValue = matchingOpps[0]['JD URL'] || matchingOpps[0]['Application URL'] || matchingOpps[0]['Opportunity ID'];
            }
            if (!jdValue) {
                return <span className="text-slate-300 font-mono text-xs">—</span>;
            }
            const strVal = String(jdValue).trim();
            const isHttp = strVal.startsWith('http://') || strVal.startsWith('https://');
            if (isHttp) {
                return (<a href={strVal} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50/90 hover:bg-blue-100 border border-blue-200/90 rounded-md transition-all shadow-2xs group cursor-pointer" title={`Open Job Description: ${strVal}`}>
            <span>View JD</span>
            <ExternalLink className="w-3 h-3 opacity-70 group-hover:opacity-100 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"/>
          </a>);
            }
            return (<button type="button" onClick={(e) => {
                    e.stopPropagation();
                    if (onRelatedClick) {
                        onRelatedClick('opportunities', strVal);
                    }
                }} className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 bg-indigo-50/90 hover:bg-indigo-100 border border-indigo-200/90 rounded-md transition-all shadow-2xs group cursor-pointer" title={`View Opportunity Details & JD Description (${strVal})`}>
          <span>View JD</span>
          <ExternalLink className="w-3 h-3 opacity-70 group-hover:opacity-100"/>
        </button>);
        }
        // URLs
        if (col.type === 'url') {
            return (<a href={String(rawVal)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 hover:underline truncate max-w-[180px]" title={String(rawVal)}>
          <span className="truncate">{rawVal}</span>
          <ExternalLink className="w-3 h-3 flex-shrink-0"/>
        </a>);
        }
        // Numbers / Hours / Minutes
        if (col.type === 'number') {
            return (<span className="font-mono text-xs font-medium text-slate-800">
          {rawVal}
        </span>);
        }
        // Standard string with tooltip truncation
        const strVal = String(rawVal);
        return (<span className="text-xs text-slate-700 font-normal truncate block max-w-[240px]" title={strVal}>
        {strVal}
      </span>);
    };
    return (<div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden flex flex-col">
      {/* Scrollable Table Container */}
      <div className="overflow-x-auto max-w-full">
        <table className="w-full text-left border-collapse min-w-max">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {onSelectionChange && (<th className="py-3.5 px-3 w-10 text-center">
                  <input type="checkbox" aria-label="Select all rows on page" checked={paginatedData.length > 0 && paginatedData.every(r => selectedIds.includes(r[primaryKey]))} onChange={(e) => {
                        const pageIds = paginatedData.map(r => r[primaryKey]).filter(Boolean);
                        if (e.target.checked) {
                            onSelectionChange(Array.from(new Set([...selectedIds, ...pageIds])));
                        }
                        else {
                            const pageSet = new Set(pageIds);
                            onSelectionChange(selectedIds.filter(id => !pageSet.has(id)));
                        }
                    }} className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"/>
                </th>)}
              {activeCols.map((col, index) => {
            const isSorted = sortKey === col.key;
            const isSticky = index === 0;
            return (<th key={col.key} onClick={() => handleSort(col.key)} className={`py-3.5 px-4 cursor-pointer select-none transition-colors hover:bg-slate-100 ${isSticky
                    ? 'sticky left-0 z-20 bg-slate-50 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)] border-r border-slate-200'
                    : ''}`}>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate">{col.label}</span>
                      <div className="text-slate-400">
                        {isSorted ? (sortDirection === 'asc' ? (<ChevronUp className="w-3.5 h-3.5 text-blue-600"/>) : (<ChevronDown className="w-3.5 h-3.5 text-blue-600"/>)) : (<ChevronsUpDown className="w-3.5 h-3.5 opacity-40 hover:opacity-100"/>)}
                      </div>
                    </div>
                  </th>);
        })}
              <th className="py-3.5 px-4 text-right w-16">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {paginatedData.length === 0 ? (<tr>
                <td colSpan={activeCols.length + (onSelectionChange ? 2 : 1)} className="py-12 text-center text-slate-400 text-xs">
                  No matching records found.
                </td>
              </tr>) : (paginatedData.map((record, rIdx) => {
                const rowId = record[primaryKey];
                const isRowSelected = onSelectionChange && rowId && selectedIds.includes(rowId);
                return (<tr key={rowId || rIdx} onClick={() => onRowClick && onRowClick(record)} className={`hover:bg-blue-50/40 transition-colors cursor-pointer group ${isRowSelected ? 'bg-blue-50/60' : ''}`}>
                  {onSelectionChange && (<td className="py-3 px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${rowId}`} checked={Boolean(isRowSelected)} onChange={(e) => {
                            if (!rowId) return;
                            if (e.target.checked) {
                                onSelectionChange([...selectedIds, rowId]);
                            }
                            else {
                                onSelectionChange(selectedIds.filter(id => id !== rowId));
                            }
                        }} className="w-3.5 h-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"/>
                    </td>)}
                  {activeCols.map((col, cIdx) => {
                const isSticky = cIdx === 0;
                return (<td key={col.key} className={`py-3 px-4 text-xs whitespace-nowrap ${isSticky
                        ? 'sticky left-0 z-10 bg-white group-hover:bg-[#f1f6ff] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.05)] border-r border-slate-100'
                        : ''}`}>
                        {renderCellContent(record, col)}
                      </td>);
            })}
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {/* View Detail Drawer */}
                      <button onClick={(e) => {
                e.stopPropagation();
                onRowClick && onRowClick(record);
            }} className="p-1.5 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors" title="View Complete Record">
                        <Eye className="w-3.5 h-3.5"/>
                      </button>

                      {/* File Preview (student-files only) */}
                      {onFilePreview && (<button onClick={(e) => {
                    e.stopPropagation();
                    onFilePreview(record);
                }} className="p-1.5 rounded text-slate-400 hover:text-purple-600 hover:bg-purple-50 transition-colors" title="Preview File">
                          <FileSearch className="w-3.5 h-3.5"/>
                        </button>)}

                      {/* Edit Record */}
                      {onEditRow && (<button onClick={(e) => {
                    e.stopPropagation();
                    onEditRow(record);
                }} className="p-1.5 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 transition-colors" title="Edit Record">
                          <Pencil className="w-3.5 h-3.5"/>
                        </button>)}

                      {/* Delete Record */}
                      {onDeleteRow && (<button onClick={(e) => {
                    e.stopPropagation();
                    onDeleteRow(record);
                }} className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors" title="Delete Record">
                          <Trash2 className="w-3.5 h-3.5"/>
                        </button>)}
                    </div>
                  </td>
                </tr>);
            }))}
          </tbody>
        </table>
      </div>

      {/* Pagination Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-slate-50/80 border-t border-slate-200 text-xs text-slate-600">
        <div className="flex items-center gap-2">
          <span>Rows per page:</span>
          <select value={pageSize} onChange={(e) => {
            setPageSize(Number(e.target.value));
            setCurrentPage(1);
        }} className="bg-white border border-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500">
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="text-slate-400 ml-2">
            Showing {data.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
            {Math.min(currentPage * pageSize, data.length)} of {data.length} records
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors">
            <ChevronLeft className="w-3.5 h-3.5"/>
          </button>
          <span className="px-2 font-medium">
            Page {currentPage} of {totalPages}
          </span>
          <button onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages || totalPages === 0} className="p-1.5 rounded bg-white border border-slate-200 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-100 transition-colors">
            <ChevronRight className="w-3.5 h-3.5"/>
          </button>
        </div>
      </div>
    </div>);
};
