import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '@/pages/LoginPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

const mockSignInWithGoogle = vi.fn();
const mockSignInLocalDemo = vi.fn();
const mockLogout = vi.fn().mockResolvedValue(undefined);
const mockNavigate = vi.fn();

let mockAuthState = {
  firebaseUser: null as { email: string } | null,
  userProfile: null as { email: string } | null,
  loading: false,
  authError: null as string | null,
  isAuthenticated: false,
  isAuthorized: false,
  isUnauthorized: false,
  defaultRoute: '/',
  signInWithGoogle: mockSignInWithGoogle,
  signInLocalDemo: mockSignInLocalDemo,
  logout: mockLogout,
};

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

vi.mock('@/firebase/config', () => ({
  isFirebaseConfigured: false,
  useEmulators: true,
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('LoginPage & UnauthorizedPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      firebaseUser: null,
      userProfile: null,
      loading: false,
      authError: null,
      isAuthenticated: false,
      isAuthorized: false,
      isUnauthorized: false,
      defaultRoute: '/',
      signInWithGoogle: mockSignInWithGoogle,
      signInLocalDemo: mockSignInLocalDemo,
      logout: mockLogout,
    };
  });

  it('renders SmartCare OS branding and triggers Google sign-in', () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.getByText('SmartCare OS')).toBeInTheDocument();
    const googleBtn = screen.getByRole('button', { name: /sign in with google/i });
    fireEvent.click(googleBtn);
    expect(mockSignInWithGoogle).toHaveBeenCalledTimes(1);
  });

  it('displays authError alert when present', () => {
    mockAuthState.authError = 'Popup blocked by browser.';
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Popup blocked by browser.');
  });

  it('renders UnauthorizedPage with account email and sign-out action', async () => {
    mockAuthState.firebaseUser = { email: 'unauth@example.com' };
    render(
      <MemoryRouter>
        <UnauthorizedPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Account Not Authorized')).toBeInTheDocument();
    expect(screen.getByText('unauth@example.com')).toBeInTheDocument();

    const signOutBtn = screen.getByRole('button', { name: /sign out & switch account/i });
    fireEvent.click(signOutBtn);
    expect(mockLogout).toHaveBeenCalledTimes(1);
  });
});
