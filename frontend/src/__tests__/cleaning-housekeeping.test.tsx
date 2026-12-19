import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CleaningTurnaroundPage } from '@/modules/cleaning/CleaningTurnaroundPage';
import { HousekeepingMobilePage } from '@/modules/housekeeping/HousekeepingMobilePage';
import {
  SEED_BEDS,
  SEED_CLEANING_REQUESTS,
  SEED_HOSPITAL_SETTINGS,
  SEED_NOTIFICATIONS,
  SEED_STAFF,
} from '@/services/seedData';

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    userProfile: {
      uid: 'u-sup',
      email: 'sup@smartcare.org',
      displayName: 'Maria Lopez',
      role: 'housekeeping_supervisor',
    },
    role: 'housekeeping_supervisor',
    hasPermission: () => true,
  }),
}));

vi.mock('@/contexts/CampusContext', () => ({
  useCampus: () => ({
    selectedCampus: 'Main Campus',
    formattedTime: '14:25',
  }),
}));

vi.mock('@/hooks/useHospitalData', () => ({
  useHospitalData: () => ({
    beds: SEED_BEDS,
    cleaningRequests: SEED_CLEANING_REQUESTS,
    staff: SEED_STAFF,
    settings: SEED_HOSPITAL_SETTINGS,
    notifications: SEED_NOTIFICATIONS,
    loading: false,
  }),
}));

vi.mock('@/services/firestoreService', () => ({
  createCleaningTask: vi.fn().mockResolvedValue('cln-new'),
  updateDocument: vi.fn().mockResolvedValue(undefined),
  verifyCleaning: vi.fn().mockResolvedValue({ approved: true }),
  markNotificationRead: vi.fn().mockResolvedValue(undefined),
}));

describe('CleaningTurnaroundPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the 5 status filter cards and active turnaround queue', () => {
    render(
      <MemoryRouter>
        <CleaningTurnaroundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('1. Pending')).toBeInTheDocument();
    expect(screen.getByText('2. Assigned')).toBeInTheDocument();
    expect(screen.getByText('3. In Progress')).toBeInTheDocument();
    expect(screen.getByText('4. Awaiting Verification')).toBeInTheDocument();
    expect(screen.getByText('5. Completed')).toBeInTheDocument();
    expect(screen.getByText('Cleaning & Turnaround')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /create cleaning task/i })).toBeInTheDocument();
  });

  it('filters queue by clicking a status card', () => {
    render(
      <MemoryRouter>
        <CleaningTurnaroundPage />
      </MemoryRouter>
    );

    const pendingCard = screen.getByText('1. Pending').closest('button');
    if (pendingCard) {
      fireEvent.click(pendingCard);
    }
    expect(pendingCard).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('HousekeepingMobilePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders mobile queue and toggles to history tab', () => {
    render(
      <MemoryRouter>
        <HousekeepingMobilePage />
      </MemoryRouter>
    );

    expect(screen.getByText('My Tasks')).toBeInTheDocument();
    const historyTab = screen.getByRole('button', { name: /history & alerts/i });
    fireEvent.click(historyTab);
    expect(historyTab).toBeInTheDocument();
  });
});
