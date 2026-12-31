import { CheckCircle2, Clock3, Eye, XCircle } from 'lucide-react';
import { getStatusStepIndex, type VerificationStatus } from '../utils/verification';

interface StatusIndicatorProps {
  status: VerificationStatus;
  size?: 'sm' | 'md';
}

export function StatusIndicator({ status, size = 'sm' }: StatusIndicatorProps) {
  const iconClass = size === 'sm' ? 'h-4 w-4 shrink-0' : 'h-4.5 w-4.5 shrink-0';
  const textClass = size === 'sm' ? 'text-xs font-semibold' : 'text-sm font-semibold';

  if (status === 'Approved') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-emerald-700 whitespace-nowrap ${textClass}`}>
        <CheckCircle2 className={iconClass} aria-hidden="true" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-red-700 whitespace-nowrap ${textClass}`}>
        <XCircle className={iconClass} aria-hidden="true" />
        <span>Rejected</span>
      </span>
    );
  }
  if (status === 'Under Review') {
    return (
      <span className={`inline-flex items-center gap-1.5 text-blue-700 whitespace-nowrap ${textClass}`}>
        <Eye className={iconClass} aria-hidden="true" />
        <span>Under Review</span>
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-1.5 text-amber-700 whitespace-nowrap ${textClass}`}>
      <Clock3 className={iconClass} aria-hidden="true" />
      <span>Pending</span>
    </span>
  );
}

interface VerificationStepperProps {
  status: VerificationStatus;
}

export function VerificationStepper({ status }: VerificationStepperProps) {
  const stepIndex = getStatusStepIndex(status);
  const steps = [
    { label: 'Submitted', sublabel: 'Pending queue' },
    { label: 'Under Review', sublabel: 'Admin inspecting' },
    {
      label: status === 'Rejected' ? 'Rejected' : 'Approved',
      sublabel: status === 'Rejected' ? 'Action needed' : 'Final decision',
    },
  ];

  return (
    <ol className="grid grid-cols-3 gap-3" aria-label="Verification progress">
      {steps.map((step, idx) => {
        const isReached = idx <= stepIndex;
        const isFinalRejected = idx === 2 && status === 'Rejected';
        const isFinalApproved = idx === 2 && status === 'Approved';

        let barClass = 'bg-slate-200';
        let labelClass = 'text-slate-500';
        if (isFinalRejected) {
          barClass = 'bg-red-600';
          labelClass = 'text-red-700';
        } else if (isFinalApproved) {
          barClass = 'bg-emerald-600';
          labelClass = 'text-emerald-700';
        } else if (isReached) {
          barClass = 'bg-blue-700';
          labelClass = 'text-slate-900';
        }

        return (
          <li key={step.label} className="min-w-0">
            <div className={`h-1.5 w-full rounded-full transition-colors ${barClass}`} />
            <p className={`mt-2 text-xs font-semibold truncate ${labelClass}`}>{step.label}</p>
            <p className="text-xs text-slate-500 truncate">{step.sublabel}</p>
          </li>
        );
      })}
    </ol>
  );
}
