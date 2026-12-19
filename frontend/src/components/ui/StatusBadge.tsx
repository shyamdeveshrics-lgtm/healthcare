import { Badge, type BadgeProps } from './Badge';

const STATUS_VARIANT_MAP: Record<string, BadgeProps['variant']> = {
  // Bed statuses
  Available: 'success',
  Occupied: 'primary',
  Reserved: 'info',
  'Under Cleaning': 'warning',
  'Pending Verification': 'warning',
  Maintenance: 'error',

  // Cleaning statuses
  Pending: 'default',
  Assigned: 'info',
  'In Progress': 'primary',
  Completed: 'info',
  'Awaiting Verification': 'warning',
  Verified: 'success',
  Rejected: 'error',

  // Equipment statuses
  'In Use': 'primary',
  'Out of Service': 'error',

  // Staff / Doctor statuses
  'On Duty': 'success',
  'On Floor': 'success',
  'In Surgery': 'warning',
  'On Call': 'info',
  'Off Shift': 'default',
  'Off Duty': 'default',
  'On Leave': 'error',

  // Priorities & Acuity
  Urgent: 'error',
  Emergency: 'error',
  Critical: 'error',
  High: 'warning',
  Moderate: 'info',
  Standard: 'default',
  Low: 'default',
  Active: 'success',
  Inactive: 'default',
  Admitted: 'primary',
  Discharged: 'default',
};

export interface StatusBadgeProps {
  status: string;
  className?: string;
}

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const variant = STATUS_VARIANT_MAP[status] ?? 'default';
  return (
    <Badge variant={variant} className={className}>
      {status}
    </Badge>
  );
}
