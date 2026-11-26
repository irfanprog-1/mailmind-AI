import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '../App';

describe('MailMind AI Frontend', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              google_oauth_configured: true,
              ai_provider: 'gemini',
              ai_configured: true,
              supabase_configured: true,
              demo_mode_enabled: true,
              redirect_uri: 'http://localhost:8000/api/auth/google/callback',
            }),
        })
      )
    );
  });

  it('renders the MailMind landing page with Google OAuth and Demo buttons', async () => {
    render(<App />);
    await waitFor(() => {
      expect(screen.getByText(/Email that reads, prioritizes/i)).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /Continue with Google \(Gmail\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Launch Interactive Demo/i })).toBeInTheDocument();
  });
});
