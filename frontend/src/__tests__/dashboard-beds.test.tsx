import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { BedManagementPage } from '@/modules/beds/BedManagementPage';
import {
  SEED_ADMISSIONS,
  SEED_BEDS,
  SEED_CLEANING_REQUESTS,
  SEED_DEPARTMENTS,
  SEED_DOCTORS,
  SEED_EQUIPMENT,
  SEED_HOSPITAL_SETTINGS,
  SEED_NOTIFICATIONS,
  SEED_PATIENTS,
  SEED_STAFF,
  SEED_WARDS,
} from '@/services/seedData';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: {
      uid: 'u-ops',
      email: 'ops@smartcare.org',
      displayName: 'Alex Rivera',
      role: 'operations_manager',
    },
    role: 'operations_manager',
    hasPermission: () => true,
  }),
}));

vi.mock('@/contexts/CampusContext', () => ({
  useCampus: () => ({
    selectedCampus: 'Main Campus',
    formattedClinicalClock: '14:25 UTC',
  }),
}));

vi.mock('@/hooks/useHospitalData', () => ({
  useHospitalData: () => ({
    beds: SEED_BEDS,
    wards: SEED_WARDS,
    departments: SEED_DEPARTMENTS,
    patients: SEED_PATIENTS,
    admissions: SEED_ADMISSIONS,
    cleaningRequests: SEED_CLEANING_REQUESTS,
    staff: SEED_STAFF,
    doctors: SEED_DOCTORS,
    equipment: SEED_EQUIPMENT,
    equipmentAllocations: [],
    equipmentMaintenance: [],
    notifications: SEED_NOTIFICATIONS,
    auditLogs: [],
    settings: SEED_HOSPITAL_SETTINGS,
    loading: false,
  }),
}));

vi.mock('@/services/firestoreService', () => ({
  allocateBed: vi.fn().mockResolvedValue({ bedCode: 'ICU-101' }),
  dischargePatient: vi.fn().mockResolvedValue({ taskCode: 'CLN-101' }),
  createDocument: vi.fn().mockResolvedValue('bed-new'),
  updateDocument: vi.fn().mockResolvedValue(undefined),
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders KPI cards and predictive insights disclaimer label', () => {
    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    );

    expect(screen.getAllByText(/bed occupancy/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/available now/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/predictive model/i).length).toBeGreaterThan(0);
  });
});

describe('BedManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders bed directory and switches to Ward View tab', () => {
    render(
      <MemoryRouter>
        <BedManagementPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /bed management/i })).toBeInTheDocument();
    const wardTab = screen.getByRole('tab', { name: /ward view/i });
    fireEvent.click(wardTab);
    expect(wardTab).toHaveAttribute('aria-selected', 'true');
  });
});
