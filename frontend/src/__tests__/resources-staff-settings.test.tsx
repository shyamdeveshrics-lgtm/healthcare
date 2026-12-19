import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ResourceManagementPage } from '@/modules/resources/ResourceManagementPage';
import { StaffManagementPage } from '@/modules/staff/StaffManagementPage';
import { SettingsPage } from '@/modules/settings/SettingsPage';
import {
  SEED_BEDS,
  SEED_CLEANING_REQUESTS,
  SEED_DEPARTMENTS,
  SEED_DOCTORS,
  SEED_EQUIPMENT,
  SEED_HOSPITAL_SETTINGS,
  SEED_STAFF,
} from '@/services/seedData';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: {
      uid: 'u-admin',
      email: 'admin@smartcare.org',
      displayName: 'Dr. Admin',
      role: 'hospital_admin',
    },
    role: 'hospital_admin',
    hasPermission: () => true,
  }),
}));

vi.mock('@/contexts/CampusContext', () => ({
  useCampus: () => ({
    selectedCampus: 'Main Campus',
    setSelectedCampus: vi.fn(),
    campuses: ['Main Campus', 'North Annex'],
    formattedClinicalClock: '14:25 UTC',
  }),
}));

vi.mock('@/hooks/useHospitalData', () => ({
  useHospitalSettings: () => ({
    settings: SEED_HOSPITAL_SETTINGS,
    loading: false,
  }),
  useHospitalData: () => ({
    beds: SEED_BEDS,
    departments: SEED_DEPARTMENTS,
    cleaningRequests: SEED_CLEANING_REQUESTS,
    staff: SEED_STAFF,
    doctors: SEED_DOCTORS,
    equipment: SEED_EQUIPMENT,
    equipmentAllocations: [],
    equipmentMaintenance: [],
    settings: SEED_HOSPITAL_SETTINGS,
    loading: false,
  }),
}));

vi.mock('@/services/firestoreService', () => ({
  createDocument: vi.fn().mockResolvedValue('doc-1'),
  updateDocument: vi.fn().mockResolvedValue(undefined),
  saveHospitalSettings: vi.fn().mockResolvedValue(undefined),
  revokeAllSessions: vi.fn().mockResolvedValue({ revokedCount: 0 }),
  logSimulatedRfidEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/services/seedData', async () => {
  const actual = await vi.importActual<typeof import('@/services/seedData')>('@/services/seedData');
  return {
    ...actual,
    seedHospitalDemoData: vi.fn().mockResolvedValue(undefined),
  };
});

describe('ResourceManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders equipment tab and switches to Demand Forecast tab with prediction label', () => {
    render(
      <MemoryRouter>
        <ResourceManagementPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/resource management/i)).toBeInTheDocument();
    const forecastTab = screen.getByRole('tab', { name: /demand forecast/i });
    fireEvent.click(forecastTab);
    expect(screen.getAllByText(/predicted status/i).length).toBeGreaterThan(0);
  });
});

describe('StaffManagementPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders staff directory with KPI cards and seeded staff member', () => {
    render(
      <MemoryRouter>
        <StaffManagementPage />
      </MemoryRouter>
    );

    expect(screen.getByText(/staff management/i)).toBeInTheDocument();
    if (SEED_STAFF.length > 0) {
      expect(screen.getByText(SEED_STAFF[0].fullName)).toBeInTheDocument();
    }
  });
});

describe('SettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders settings tabs and shows Seed Demo Hospital Data button in Integrations & Security', () => {
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: /settings/i })).toBeInTheDocument();
    const integrationsTab = screen.getByRole('tab', { name: /integrations/i });
    fireEvent.click(integrationsTab);
    expect(screen.getByRole('button', { name: /seed demo hospital data/i })).toBeInTheDocument();
  });
});
