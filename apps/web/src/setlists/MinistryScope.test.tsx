import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/useAuth';
import { authStateFor } from '../test/authState';
import { fakeSetlistApi } from '../test/fakeSetlistApi';
import { createSetlistApi } from './setlistApi';
import { MinistryScope, RepertoryScope } from './MinistryScope';
import { useSetlistApi } from './SetlistApiContext';

vi.mock('./setlistApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./setlistApi')>()),
  createSetlistApi: vi.fn(),
}));

vi.mock('../agenda/agendaApi', () => ({
  createAgendaApi: () => ({
    listSchedules: async () => [],
    listRoles: async () => [],
    watchMyAssignments: () => () => undefined,
  }),
}));

const services = {} as never;

function ApiProbe() {
  const api = useSetlistApi();
  return <p>{api.subscribeSetlists.toString().includes('null') ? 'nulo' : 'real'}</p>;
}

/** Estado local da subárvore de repertórios: precisa zerar quando o ministério muda. */
function Counter() {
  const [n, setN] = useState(0);
  return <button onClick={() => setN(n + 1)}>contador {n}</button>;
}

describe('MinistryScope', () => {
  beforeEach(() => {
    vi.mocked(createSetlistApi).mockReset();
    vi.mocked(createSetlistApi).mockImplementation(() => fakeSetlistApi());
  });

  it('sem ministério usa a API nula e não cria a API real', () => {
    render(
      <AuthContext.Provider value={{ ...authStateFor(null), ministry: null }}>
        <MemoryRouter>
          <MinistryScope services={services}>
            <p>filho</p>
          </MinistryScope>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText('filho')).toBeInTheDocument();
    expect(createSetlistApi).not.toHaveBeenCalled();
  });

  it('com ministério cria a API desse ministério', () => {
    render(
      <AuthContext.Provider value={authStateFor('member')}>
        <MemoryRouter>
          <MinistryScope services={services}>
            <ApiProbe />
          </MinistryScope>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(createSetlistApi).toHaveBeenCalledWith(services, { ministryId: 'hajaluz' });
  });

  it('trocar de ministério remonta só a subárvore de repertórios', () => {
    const base = authStateFor('member');
    const tree = (ministryId: string) => (
      <AuthContext.Provider value={{ ...base, ministry: { ...base.ministry!, id: ministryId } }}>
        <MemoryRouter initialEntries={['/repertorios/r1']}>
          <p>app fora do escopo</p>
          <MinistryScope services={services}>
            <RepertoryScope>
              <Counter />
            </RepertoryScope>
          </MinistryScope>
        </MemoryRouter>
      </AuthContext.Provider>
    );
    const { rerender } = render(tree('hajaluz'));
    fireEvent.click(screen.getByRole('button', { name: 'contador 0' }));
    expect(screen.getByRole('button', { name: 'contador 1' })).toBeInTheDocument();
    rerender(tree('outro'));
    expect(screen.getByRole('button', { name: 'contador 0' })).toBeInTheDocument();
    expect(screen.getByText('app fora do escopo')).toBeInTheDocument();
    expect(createSetlistApi).toHaveBeenLastCalledWith(services, { ministryId: 'outro' });
  });
});
