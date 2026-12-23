import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PantryItem, UserProfile } from '../../types';
import { PantryView } from '../PantryView';

const mockScanPantryImage = vi.fn();
const mockSavePantryItem = vi.fn();
const mockDeleteUserDoc = vi.fn();

vi.mock('../../services/api', () => ({
  api: {
    scanPantryImage: (...args: unknown[]) => mockScanPantryImage(...args),
  },
}));

vi.mock('../../services/firestoreService', () => ({
  savePantryItem: (...args: unknown[]) => mockSavePantryItem(...args),
  deleteUserDoc: (...args: unknown[]) => mockDeleteUserDoc(...args),
}));

const profile: UserProfile = {
  uid: 'u_pantry_1',
  displayName: 'Anna Nowak',
  email: 'anna@example.com',
  role: 'user',
  sportLevel: 'początkujący',
  primaryGoal: 'Zdrowe odżywianie',
  dailyCaloriesTarget: 2100,
  mealsPerDay: 4,
};

const existingItems: PantryItem[] = [
  {
    id: 'p_1',
    userId: 'u_pantry_1',
    name: 'Ryż basmati',
    quantity: 500,
    unit: 'g',
    category: 'Zboża',
    status: 'confirmed',
    source: 'manual',
  },
];

describe('PantryView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSavePantryItem.mockResolvedValue('p_new');
    mockDeleteUserDoc.mockResolvedValue(undefined);

    class MockFileReader {
      result: string | ArrayBuffer | null = 'data:image/jpeg;base64,ZmFrZV9pbWFnZQ==';
      onload: (() => void) | null = null;
      readAsDataURL() {
        this.onload?.();
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
  });

  it('adds a manual pantry item as confirmed inventory', async () => {
    const user = userEvent.setup();
    render(<PantryView profile={profile} pantryItems={existingItems} />);

    const nameInput = screen.getByPlaceholderText(/Pierś z kurczaka/i);
    await user.type(nameInput, 'Jaja L');

    const qtyInput = screen.getByLabelText('Ilość');
    await user.clear(qtyInput);
    await user.type(qtyInput, '12');

    await user.click(screen.getByRole('button', { name: 'Dodaj do spiżarni' }));

    await waitFor(() => {
      expect(mockSavePantryItem).toHaveBeenCalledWith('u_pantry_1', {
        name: 'Jaja L',
        quantity: 12,
        unit: 'szt',
        category: 'Nabiał i jaja',
        status: 'confirmed',
        confidence: 1,
        source: 'manual',
      });
    });
  });

  it('partitions AI pantry scan results: auto-confirms high confidence and queues uncertain items for review', async () => {
    const user = userEvent.setup();
    mockScanPantryImage.mockResolvedValue({
      summary: 'Rozpoznano 2 produkty w lodówce (1 wymaga potwierdzenia).',
      items: [
        {
          name: 'Skyr waniliowy',
          quantity: 3,
          unit: 'szt',
          category: 'Nabiał i jaja',
          confidence: 0.91,
          needsConfirmation: false,
        },
        {
          name: 'Twaróg chudy',
          quantity: 250,
          unit: 'g',
          category: 'Nabiał i jaja',
          confidence: 0.68,
          needsConfirmation: true,
          clarificationQuestion: 'Czy opakowanie ma 250 g?',
        },
      ],
    });

    const { container } = render(<PantryView profile={profile} pantryItems={existingItems} />);

    const fileInput = container.querySelector('input[type="file"]:not([capture])') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const file = new File(['fake'], 'fridge.jpg', { type: 'image/jpeg' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Only high-confidence item should be auto-saved!
    await waitFor(() => {
      expect(mockSavePantryItem).toHaveBeenCalledTimes(1);
      expect(mockSavePantryItem).toHaveBeenCalledWith('u_pantry_1', {
        name: 'Skyr waniliowy',
        quantity: 3,
        unit: 'szt',
        category: 'Nabiał i jaja',
        status: 'confirmed',
        confidence: 0.91,
        source: 'ai_photo',
      });
    });

    // Uncertain item appears in review queue with clarification prompt
    expect(await screen.findByText('Czy opakowanie ma 250 g?')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Twaróg chudy')).toBeInTheDocument();

    // Edit uncertain quantity from 250 -> 500 before confirming
    const uncertainQty = screen.getByDisplayValue('250');
    await user.clear(uncertainQty);
    await user.type(uncertainQty, '500');

    await user.click(screen.getByRole('button', { name: 'Potwierdź' }));

    await waitFor(() => {
      expect(mockSavePantryItem).toHaveBeenCalledTimes(2);
      expect(mockSavePantryItem).toHaveBeenLastCalledWith('u_pantry_1', {
        name: 'Twaróg chudy',
        quantity: 500,
        unit: 'g',
        category: 'Nabiał i jaja',
        status: 'confirmed',
        confidence: 0.68,
        source: 'ai_photo',
      });
    });

    expect(screen.queryByText('Czy opakowanie ma 250 g?')).not.toBeInTheDocument();
  });

  it('allows rejecting an uncertain item without saving it to Firestore', async () => {
    const user = userEvent.setup();
    mockScanPantryImage.mockResolvedValue({
      summary: 'Niepewny produkt.',
      items: [
        {
          name: 'Nieznany sos',
          quantity: 1,
          unit: 'szt',
          category: 'Inne',
          confidence: 0.45,
          needsConfirmation: true,
        },
      ],
    });

    const { container } = render(<PantryView profile={profile} pantryItems={[]} />);
    const fileInput = container.querySelector('input[type="file"]:not([capture])') as HTMLInputElement;
    fireEvent.change(fileInput, {
      target: { files: [new File(['x'], 'pantry.png', { type: 'image/png' })] },
    });

    expect(await screen.findByDisplayValue('Nieznany sos')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Odrzuć' }));

    expect(screen.queryByDisplayValue('Nieznany sos')).not.toBeInTheDocument();
    expect(mockSavePantryItem).not.toHaveBeenCalled();
  });
});
