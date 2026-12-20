import type { UserRole } from '@/types';

export type AppModule =
  | 'dashboard'
  | 'beds'
  | 'cleaning'
  | 'housekeeping'
  | 'resources'
  | 'staff'
  | 'settings';

export type Permission =
  | 'view:dashboard'
  | 'view:beds'
  | 'manage:beds'
  | 'admit:patients'
  | 'view:cleaning'
  | 'manage:cleaning'
  | 'verify:cleaning'
  | 'view:housekeeping_mobile'
  | 'execute:cleaning_task'
  | 'view:resources'
  | 'manage:resources'
  | 'view:staff'
  | 'manage:staff'
  | 'view:settings'
  | 'manage:settings';

export const ROLE_LABELS: Record<UserRole, string> = {
  hospital_admin: 'Hospital Administrator',
  operations_manager: 'Operations Manager',
  doctor: 'Doctor',
  housekeeping_supervisor: 'Housekeeping Supervisor',
  housekeeping_staff: 'Housekeeping Staff',
  resource_manager: 'Resource Manager',
};

export const ROLE_PERMISSIONS: Record<UserRole, Permission[]> = {
  hospital_admin: [
    'view:dashboard',
    'view:beds',
    'manage:beds',
    'admit:patients',
    'view:cleaning',
    'manage:cleaning',
    'verify:cleaning',
    'view:housekeeping_mobile',
    'execute:cleaning_task',
    'view:resources',
    'manage:resources',
    'view:staff',
    'manage:staff',
    'view:settings',
    'manage:settings',
  ],
  operations_manager: [
    'view:dashboard',
    'view:beds',
    'manage:beds',
    'admit:patients',
    'view:cleaning',
    'manage:cleaning',
    'verify:cleaning',
    'view:resources',
    'manage:resources',
    'view:staff',
    'manage:staff',
  ],
  doctor: [
    'view:dashboard',
    'view:beds',
    'admit:patients',
    'view:resources',
  ],
  housekeeping_supervisor: [
    'view:dashboard',
    'view:beds',
    'view:cleaning',
    'manage:cleaning',
    'verify:cleaning',
    'view:housekeeping_mobile',
    'view:staff',
  ],
  housekeeping_staff: [
    'view:housekeeping_mobile',
    'execute:cleaning_task',
  ],
  resource_manager: [
    'view:dashboard',
    'view:resources',
    'manage:resources',
  ],
};

export const MODULE_REQUIRED_PERMISSION: Record<AppModule, Permission> = {
  dashboard: 'view:dashboard',
  beds: 'view:beds',
  cleaning: 'view:cleaning',
  housekeeping: 'view:housekeeping_mobile',
  resources: 'view:resources',
  staff: 'view:staff',
  settings: 'view:settings',
};

export function hasPermission(role: UserRole | undefined | null, permission: Permission): boolean {
  if (!role) return false;
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function canAccessModule(role: UserRole | undefined | null, module: AppModule): boolean {
  return hasPermission(role, MODULE_REQUIRED_PERMISSION[module]);
}

export function getDefaultRouteForRole(role: UserRole | undefined | null): string {
  if (role === 'housekeeping_staff') return '/housekeeping';
  return '/';
}
