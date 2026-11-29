import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { MinistriesApi } from '../ministries/ministriesApi';
import { createFakeMinistriesApi } from '../test/fakeMinistriesApi';
import { GestaoPage } from './GestaoPage';

describe('GestaoPage: menu com ícones e chevron (paper 42)', () => {
  it('cada linha do menu tem ícone, texto e chevron', async () => {
    const api: MinistriesApi = createFakeMinistriesApi({
      listAllPendingRequests: vi.fn(() => Promise.resolve([])),
      listMinistries: vi.fn(() => Promise.resolve([])),
    });
    render(
      <MemoryRouter>
        <GestaoPage api={api} />
      </MemoryRouter>,
    );
    await screen.findByText('Nenhum pedido pendente');
    for (const name of [/^Ministérios/, /^Estatísticas da app/, /^Admins da app/]) {
      const row = screen.getByRole('link', { name });
      expect(row.querySelector('.menu-icon svg')).not.toBeNull();
      expect(row.querySelector('svg polyline')).not.toBeNull();
    }
  });
});
