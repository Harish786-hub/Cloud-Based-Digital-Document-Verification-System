import { useMemo, useState } from 'react';
import { FileUp, Search, ChevronRight } from 'lucide-react';
import {
  VERIFICATION_STATUSES,
  computeSummaryMetrics,
  filterVerifications,
  formatDateShort,
  type VerificationRecord,
  type VerificationStatus,
} from '../utils/verification';
import { StatusIndicator } from './StatusIndicator';

interface UserDashboardProps {
  records: VerificationRecord[];
  loading: boolean;
  error: string | null;
  onNewRequest: () => void;
  onSelectRecord: (record: VerificationRecord) => void;
}

const FILTER_OPTIONS: Array<'All' | VerificationStatus> = [
  'All',
  ...VERIFICATION_STATUSES,
];

export function UserDashboard({
  records,
  loading,
  error,
  onNewRequest,
  onSelectRecord,
}: UserDashboardProps) {
  const [statusFilter, setStatusFilter] = useState<'All' | VerificationStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const metrics = useMemo(() => computeSummaryMetrics(records), [records]);
  const filtered = useMemo(
    () => filterVerifications(records, statusFilter, searchQuery),
    [records, statusFilter, searchQuery]
  );

  return (
    <div className="max-w-7xl mx-auto px-6 lg:px-10 py-8 lg:py-10 space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-slate-900">
            Verification dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track your submitted ID documents, current review stage, and remarks from our team.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewRequest}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileUp className="h-4 w-4" aria-hidden="true" />
          <span>New Verification</span>
        </button>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Total submissions</p>
          <p className="mt-2 text-3xl font-semibold text-slate-900 font-mono tabular-nums">
            {metrics.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pending &amp; reviewing</p>
          <p className="mt-2 text-3xl font-semibold text-blue-700 font-mono tabular-nums">
            {metrics.pending + metrics.underReview}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Approved</p>
          <p className="mt-2 text-3xl font-semibold text-emerald-700 font-mono tabular-nums">
            {metrics.approved}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Rejected</p>
          <p className="mt-2 text-3xl font-semibold text-red-700 font-mono tabular-nums">
            {metrics.rejected}
          </p>
        </div>
      </div>

      {/* Toolbar: Segmented status filter + search */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
            role="tablist"
            aria-label="Filter submissions by status"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = statusFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(option)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {option}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-72">
            <label htmlFor="user-search" className="sr-only">
              Search submissions
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="user-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search reference, ID, or note..."
              className="w-full pl-9 pr-3 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="m-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        {loading && (
          <div className="p-6 space-y-3" aria-label="Loading submissions">
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        )}

        {!loading && records.length === 0 && !error && (
          <div className="px-6 py-16 text-center">
            <p className="text-base font-semibold text-slate-900">No verification requests yet</p>
            <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
              Upload a valid passport, driver license, national ID, or residence permit to begin verification.
            </p>
            <button
              type="button"
              onClick={onNewRequest}
              className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors cursor-pointer"
            >
              <FileUp className="h-4 w-4" aria-hidden="true" />
              <span>Submit Your First ID</span>
            </button>
          </div>
        )}

        {!loading && records.length > 0 && filtered.length === 0 && (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900">No matching submissions</p>
            <p className="mt-1 text-sm text-slate-600">
              Try clearing your search or switching status filters.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('All');
                setSearchQuery('');
              }}
              className="mt-4 text-sm font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              Reset filters
            </button>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <>
            {/* Desktop table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="py-3 px-5">Reference</th>
                    <th className="py-3 px-4">Document</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Admin remarks</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filtered.map((rec) => (
                    <tr
                      key={rec.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {rec.referenceCode}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900">{rec.documentType}</p>
                        <p className="text-xs text-slate-500 truncate max-w-[200px]">
                          {rec.documentName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 font-mono whitespace-nowrap tabular-nums">
                        {formatDateShort(rec.submittedAt)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusIndicator status={rec.status} />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-[240px] truncate">
                        {rec.adminRemarks || 'No remarks yet'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => onSelectRecord(rec)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap cursor-pointer"
                          aria-label={`View details for ${rec.referenceCode}`}
                        >
                          <span>View details</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile card list */}
            <ul className="md:hidden divide-y divide-slate-200">
              {filtered.map((rec) => (
                <li key={rec.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-medium text-slate-500 tabular-nums">
                        {rec.referenceCode}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                        {rec.documentType}
                      </p>
                      <p className="text-xs text-slate-500 truncate">{rec.documentName}</p>
                    </div>
                    <StatusIndicator status={rec.status} />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 text-xs text-slate-500">
                    <span className="font-mono tabular-nums">{formatDateShort(rec.submittedAt)}</span>
                    <button
                      type="button"
                      onClick={() => onSelectRecord(rec)}
                      className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:text-blue-800 cursor-pointer"
                    >
                      <span>Details</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {rec.adminRemarks && (
                    <p className="mt-2 text-xs text-slate-600 bg-slate-50 rounded-md px-3 py-2 border border-slate-200">
                      {rec.adminRemarks}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
