import { describe, it, expect } from 'vitest';
import {
  canAccessModule,
  getDefaultRouteForRole,
  hasPermission,
  ROLE_LABELS,
  type AppModule,
} from '@/lib/rbac';
import type { UserRole } from '@/types';

describe('RBAC helpers', () => {
  it('grants hospital_admin access to every module', () => {
    const modules: AppModule[] = [
      'dashboard',
      'beds',
      'cleaning',
      'housekeeping',
      'resources',
      'staff',
      'settings',
    ];
    for (const mod of modules) {
      expect(canAccessModule('hospital_admin', mod)).toBe(true);
    }
    expect(hasPermission('hospital_admin', 'manage:settings')).toBe(true);
  });

  it('restricts housekeeping_staff to housekeeping mobile only', () => {
    expect(canAccessModule('housekeeping_staff', 'housekeeping')).toBe(true);
    expect(hasPermission('housekeeping_staff', 'execute:cleaning_task')).toBe(true);

    expect(canAccessModule('housekeeping_staff', 'dashboard')).toBe(false);
    expect(canAccessModule('housekeeping_staff', 'beds')).toBe(false);
    expect(canAccessModule('housekeeping_staff', 'cleaning')).toBe(false);
    expect(canAccessModule('housekeeping_staff', 'settings')).toBe(false);
    expect(getDefaultRouteForRole('housekeeping_staff')).toBe('/housekeeping');
  });

  it('allows doctor to view beds and admit patients, but not manage settings or cleaning', () => {
    expect(canAccessModule('doctor', 'dashboard')).toBe(true);
    expect(canAccessModule('doctor', 'beds')).toBe(true);
    expect(canAccessModule('doctor', 'resources')).toBe(true);
    expect(hasPermission('doctor', 'admit:patients')).toBe(true);

    expect(canAccessModule('doctor', 'cleaning')).toBe(false);
    expect(canAccessModule('doctor', 'settings')).toBe(false);
    expect(getDefaultRouteForRole('doctor')).toBe('/');
  });

  it('allows housekeeping_supervisor to verify cleaning but not admit patients', () => {
    expect(canAccessModule('housekeeping_supervisor', 'cleaning')).toBe(true);
    expect(hasPermission('housekeeping_supervisor', 'verify:cleaning')).toBe(true);
    expect(hasPermission('housekeeping_supervisor', 'admit:patients')).toBe(false);
  });

  it('allows resource_manager to manage resources only alongside dashboard', () => {
    expect(canAccessModule('resource_manager', 'dashboard')).toBe(true);
    expect(canAccessModule('resource_manager', 'resources')).toBe(true);
    expect(hasPermission('resource_manager', 'manage:resources')).toBe(true);
    expect(canAccessModule('resource_manager', 'beds')).toBe(false);
  });

  it('handles null/undefined roles safely and exposes labels for all 6 roles', () => {
    expect(hasPermission(null, 'view:dashboard')).toBe(false);
    expect(canAccessModule(undefined, 'beds')).toBe(false);
    expect(getDefaultRouteForRole(null)).toBe('/');

    const roles: UserRole[] = [
      'hospital_admin',
      'operations_manager',
      'doctor',
      'housekeeping_supervisor',
      'housekeeping_staff',
      'resource_manager',
    ];
    for (const r of roles) {
      expect(ROLE_LABELS[r]).toBeTruthy();
    }
  });
});
