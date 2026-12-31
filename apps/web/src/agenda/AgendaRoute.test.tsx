import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthState } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import type { FirebaseServices } from '../lib/firebase';
import { SetlistsProvider } from '../setlists/SetlistsProvider';
import { fakeSetlistApi } from '../test/fakeSetlistApi';
import { AgendaRoute } from './AgendaRoute';

vi.mock('./agendaApi', () => ({
  createAgendaApi: vi.fn(() => ({
    listRoles: async () => [],
    listMembers: async () => [],
    createRole: async () => {},
    deleteRole: async () => {},
    setMemberRoles: async () => {},
    listUnavailability: async () => [],
    createUnavailability: async () => {},
    deleteUnavailability: async () => {},
    listSchedules: async () => [],
    createScheduleWithAssignments: async () => {},
  })),
}));

const services = {} as FirebaseServices;

function renderAt(auth: AuthState) {
  const setlistApi = fakeSetlistApi();
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/agenda']}>
        <Routes>
          <Route path="/" element={<p>Início</p>} />
          <Route
            path="/agenda"
            element={
              <SetlistsProvider api={setlistApi}>
                <AgendaRoute services={services} />
              </SetlistsProvider>
            }
          />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('AgendaRoute', () => {
  it('mostra "Carregando…", sem redirecionar, enquanto os vínculos do ministério carregam', () => {
    renderAt({ ...authStateFor(null), ministryPending: true });
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…');
    expect(screen.queryByText('Início')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Escala' })).not.toBeInTheDocument();
  });
});
