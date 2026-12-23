import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { AuthGate } from '../AuthOnboarding';

describe('AuthGate graphic login interface', () => {
  const createProps = () => ({
    onGuestEnter: vi.fn(),
    onGoogleLogin: vi.fn().mockResolvedValue(undefined),
    onAppleLogin: vi.fn().mockResolvedValue(undefined),
    onEmailLogin: vi.fn().mockResolvedValue(undefined),
    onEmailRegister: vi.fn().mockResolvedValue(undefined),
    onPasswordReset: vi.fn().mockResolvedValue(undefined),
    authError: null as string | null,
    authSuccess: null as string | null,
    loading: false,
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders only the exact attached login graphic and activates only its controls', () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    const heroImg = screen.getByAltText('MK-AISPORT.AI.STUDIO Athletic Performance AI');
    expect(heroImg).toHaveAttribute('src', './assets/aistudio/1797870510849_111345e2.jpg');

    expect(screen.getByLabelText('E-mail lub login')).toBeInTheDocument();
    expect(screen.getByLabelText('Hasło')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pokaż hasło' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zapomniałeś hasła?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaloguj się' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zaloguj się przez MTC OS / Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wejdź jako gość / tymczasowy' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zarejestruj się' })).toBeInTheDocument();

    // No extra buttons added (no language switcher, no Apple button, no dialog at rest)
    expect(screen.queryByRole('button', { name: 'Wybierz język' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('submits email & password login and toggles password visibility', async () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    const emailInput = screen.getByLabelText('E-mail lub login');
    const passwordInput = screen.getByLabelText('Hasło');

    expect(passwordInput).toHaveAttribute('type', 'password');
    fireEvent.click(screen.getByRole('button', { name: 'Pokaż hasło' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    fireEvent.change(emailInput, { target: { value: 'athlete@mk-sport.pl' } });
    fireEvent.change(passwordInput, { target: { value: 'StrongPass123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zaloguj się' }));

    await waitFor(() => {
      expect(props.onEmailLogin).toHaveBeenCalledWith('athlete@mk-sport.pl', 'StrongPass123', true);
    });
  });

  it('shows inline alert if Zaloguj się is clicked with empty fields', () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Zaloguj się' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Wpisz adres e-mail i hasło.');
    expect(props.onEmailLogin).not.toHaveBeenCalled();
  });

  it('triggers Google login and Guest mode directly from the graphic tiles', () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Zaloguj się przez MTC OS / Google' }));
    expect(props.onGoogleLogin).toHaveBeenCalledWith(true);

    fireEvent.click(screen.getByRole('button', { name: 'Wejdź jako gość / tymczasowy' }));
    expect(props.onGuestEnter).toHaveBeenCalledTimes(1);
  });

  it('handles password reset directly when email is filled or opens dialog when empty', async () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    // Empty email -> opens reset modal
    fireEvent.click(screen.getByRole('button', { name: 'Zapomniałeś hasła?' }));
    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByPlaceholderText('twoj.email@domena.pl'), {
      target: { value: 'reset@mk-sport.pl' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Wyślij link resetujący' }));
    await waitFor(() => {
      expect(props.onPasswordReset).toHaveBeenCalledWith('reset@mk-sport.pl');
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    // Filled email -> resets immediately
    fireEvent.change(screen.getByLabelText('E-mail lub login'), {
      target: { value: 'direct@mk-sport.pl' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Zapomniałeś hasła?' }));
    await waitFor(() => {
      expect(props.onPasswordReset).toHaveBeenCalledWith('direct@mk-sport.pl');
    });
  });

  it('opens registration dialog from Zarejestruj się and submits new account', async () => {
    const props = createProps();
    render(<AuthGate {...props} />);

    fireEvent.click(screen.getByRole('button', { name: 'Zarejestruj się' }));
    const dialog = screen.getByRole('dialog');

    fireEvent.change(within(dialog).getByPlaceholderText('np. Jan Kowalski'), {
      target: { value: 'Jan Nowak' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('twoj.email@domena.pl'), {
      target: { value: 'new@mk-sport.pl' },
    });
    fireEvent.change(within(dialog).getByPlaceholderText('Minimum 6 znaków'), {
      target: { value: 'StrongPass123' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Utwórz konto' }));

    await waitFor(() => {
      expect(props.onEmailRegister).toHaveBeenCalledWith(
        'new@mk-sport.pl',
        'StrongPass123',
        'Jan Nowak',
        true
      );
    });
  });

  it('shows authError banner when Firebase returns an error', () => {
    const props = createProps();
    render(<AuthGate {...props} authError="Nieprawidłowy adres e-mail lub hasło." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Nieprawidłowy adres e-mail lub hasło.');
  });
});
