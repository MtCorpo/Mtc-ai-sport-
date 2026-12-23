import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, SUPER_ADMIN_EMAIL } from '../firebase';
import type {
  ActivityLog,
  AuthSession,
  CoachMessage,
  DemandMetric,
  EcosystemOrder,
  ErrorLog,
  MealPlanDay,
  PantryItem,
  ShoppingItem,
  SosAlert,
  SosResponder,
  SyncLog,
  SystemConfig,
  UserProfile,
  WearableDevice,
  WearableSample,
  Workout,
  YouTubePlaylist,
} from '../types';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

function isGuestContext(uid?: string): boolean {
  return uid === 'guest_preview' || !auth.currentUser;
}

export async function upsertUserProfile(
  uid: string,
  email: string,
  data: Partial<UserProfile>,
  isNew: boolean
): Promise<void> {
  if (isGuestContext(uid)) return;
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    if (isNew) {
      const role: 'user' | 'admin' = email === SUPER_ADMIN_EMAIL ? 'admin' : 'user';
      await setDoc(ref, {
        uid,
        displayName: (data.displayName || 'Zawodnik MK').slice(0, 80),
        email: email.slice(0, 160),
        ...(data.photoURL ? { photoURL: data.photoURL.slice(0, 500) } : {}),
        role,
        sportLevel: data.sportLevel || 'średniozaawansowany',
        primaryGoal: (data.primaryGoal || 'Poprawa wytrzymałości i siły').slice(0, 160),
        weightKg: Number(data.weightKg) || 75,
        heightCm: Number(data.heightCm) || 178,
        dailyCaloriesTarget: Math.round(Number(data.dailyCaloriesTarget) || 2500),
        mealsPerDay: Math.round(Number(data.mealsPerDay) || 5),
        dietPreferences: (data.dietPreferences || 'zbilansowana sportowa').slice(0, 200),
        allergies: (data.allergies || []).slice(0, 20),
        exclusions: (data.exclusions || []).slice(0, 30),
        privacySettings: data.privacySettings || {
          shareSosLocation: false,
          receiveNearbySos: false,
          sosRegionLabel: 'Warszawa Centrum',
          shareAggregateDemand: true,
        },
        notificationSettings: data.notificationSettings || {
          workoutReminders: true,
          mealReminders: true,
          hydrationReminders: true,
          sosAlerts: true,
        },
        twoFactorEnabled: Boolean(data.twoFactorEnabled),
        wearableSyncIntervalMin: Number.isFinite(data.wearableSyncIntervalMin) ? Number(data.wearableSyncIntervalMin) : 15,
        watchNotifications: data.watchNotifications || {
          workoutReminders: true,
          hydrationReminders: true,
          workoutCompletion: true,
          activityAlerts: true,
          sosAlerts: true,
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...(data.displayName ? { displayName: data.displayName.slice(0, 80) } : {}),
        ...(data.sportLevel ? { sportLevel: data.sportLevel } : {}),
        ...(data.primaryGoal ? { primaryGoal: data.primaryGoal.slice(0, 160) } : {}),
        ...(data.weightKg !== undefined ? { weightKg: Number(data.weightKg) } : {}),
        ...(data.heightCm !== undefined ? { heightCm: Number(data.heightCm) } : {}),
        ...(data.dailyCaloriesTarget !== undefined ? { dailyCaloriesTarget: Math.round(Number(data.dailyCaloriesTarget)) } : {}),
        ...(data.mealsPerDay !== undefined ? { mealsPerDay: Math.round(Number(data.mealsPerDay)) } : {}),
        ...(data.dietPreferences !== undefined ? { dietPreferences: data.dietPreferences.slice(0, 200) } : {}),
        ...(data.allergies !== undefined ? { allergies: data.allergies.slice(0, 20) } : {}),
        ...(data.exclusions !== undefined ? { exclusions: data.exclusions.slice(0, 30) } : {}),
        ...(data.privacySettings !== undefined ? { privacySettings: data.privacySettings } : {}),
        ...(data.notificationSettings !== undefined ? { notificationSettings: data.notificationSettings } : {}),
        ...(data.twoFactorEnabled !== undefined ? { twoFactorEnabled: Boolean(data.twoFactorEnabled) } : {}),
        ...(data.twoFactorSecretEnc !== undefined ? { twoFactorSecretEnc: data.twoFactorSecretEnc.slice(0, 160) } : {}),
        ...(data.wearableSyncIntervalMin !== undefined
          ? { wearableSyncIntervalMin: Math.min(1440, Math.max(0, Math.round(Number(data.wearableSyncIntervalMin)))) }
          : {}),
        ...(data.watchNotifications !== undefined ? { watchNotifications: data.watchNotifications } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function seedInitialUserWorkspace(profile: UserProfile): Promise<void> {
  const uid = profile.uid;
  const batch = writeBatch(db);

  const starterWorkouts: Array<Omit<Workout, 'id' | 'createdAt' | 'updatedAt'>> = [
    {
      userId: uid,
      title: 'Siła funkcjonalna i stabilizacja core',
      dayOfWeek: 0,
      type: 'siłowy',
      durationMin: 55,
      intensity: 'wysoka',
      status: 'zaplanowany',
      reminderTime: '17:30',
      notes: 'Kontroluj fazę ekscentryczną przez 3 sekundy.',
      exercises: [
        { id: 'ex_1', name: 'Przysiad goblet z hantlem', sets: 4, reps: '10', restSec: 90 },
        { id: 'ex_2', name: 'Wyciskanie sztangielek na ławce skośnej', sets: 4, reps: '8-10', restSec: 90 },
        { id: 'ex_3', name: 'Wiosłowanie hantlem w opadzie', sets: 3, reps: '12', restSec: 75 },
        { id: 'ex_4', name: 'Deska dynamiczna (Plank)', sets: 3, reps: '45s', restSec: 45 },
      ],
    },
    {
      userId: uid,
      title: 'Bieg tempowy i interwały progowe',
      dayOfWeek: 2,
      type: 'interwały',
      durationMin: 45,
      intensity: 'wysoka',
      status: 'zaplanowany',
      reminderTime: '07:00',
      notes: 'Rozgrzewka 10 min truchtu + 6x3 min w tempie progowym.',
      exercises: [
        { id: 'ex_5', name: 'Rozgrzewka dynamiczna i skipy', sets: 1, reps: '10 min', restSec: 60 },
        { id: 'ex_6', name: 'Odcinki progowe 85% HRmax', sets: 6, reps: '3 min', restSec: 90 },
        { id: 'ex_7', name: 'Schłodzenie i rozciąganie łydek', sets: 1, reps: '8 min', restSec: 0 },
      ],
    },
    {
      userId: uid,
      title: 'Mobilność stawowa i regeneracja aktywna',
      dayOfWeek: 4,
      type: 'mobilność',
      durationMin: 35,
      intensity: 'niska',
      status: 'zaplanowany',
      reminderTime: '18:00',
      notes: 'Pamiętaj o nawodnieniu elektrolitami MICROKROPELKA.',
      exercises: [
        { id: 'ex_8', name: 'Rolowanie powięziowe nóg i pleców', sets: 2, reps: '5 min', restSec: 30 },
        { id: 'ex_9', name: 'Otwarcie bioder 90/90', sets: 3, reps: '10/strona', restSec: 30 },
      ],
    },
  ];

  for (const w of starterWorkouts) {
    const id = makeSafeId('wrk');
    batch.set(doc(db, 'users', uid, 'workouts', id), {
      ...w,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const starterPantry: Array<Omit<PantryItem, 'id' | 'createdAt' | 'updatedAt'>> = [
    { userId: uid, name: 'Płatki owsiane górskie', quantity: 500, unit: 'g', category: 'Zboża', status: 'confirmed', confidence: 1, source: 'manual' },
    { userId: uid, name: 'Jaja kurze', quantity: 10, unit: 'szt', category: 'Nabiał i jaja', status: 'confirmed', confidence: 1, source: 'manual' },
    { userId: uid, name: 'Woda mineralna MICROKROPELKA', quantity: 3, unit: 'l', category: 'Napoje', status: 'confirmed', confidence: 1, source: 'manual' },
    { userId: uid, name: 'Banan', quantity: 4, unit: 'szt', category: 'Warzywa i owoce', status: 'confirmed', confidence: 1, source: 'manual' },
  ];

  for (const p of starterPantry) {
    const id = makeSafeId('pan');
    batch.set(doc(db, 'users', uid, 'pantryItems', id), {
      ...p,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  const plId = makeSafeId('pl');
  batch.set(doc(db, 'users', uid, 'playlists', plId), {
    userId: uid,
    name: 'Trening Siłowy & Interwały',
    category: 'trening',
    videos: [
      {
        id: 'vid_1',
        youtubeId: 'ml6cT4AZdqI',
        title: '30-minutowy trening interwałowy HIIT bez sprzętu',
        channel: 'Trening Funkcjonalny',
        duration: '30:12',
        favorite: true,
        addedAt: new Date().toISOString(),
      },
      {
        id: 'vid_2',
        youtubeId: 'g_tea8ZNk5A',
        title: 'Mobilność kręgosłupa i bioder po bieganiu',
        channel: 'Regeneracja Sportowa',
        duration: '15:05',
        favorite: false,
        addedAt: new Date().toISOString(),
      },
    ],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/seed`);
  }
}

export function subscribeUserProfile(uid: string, cb: (profile: UserProfile | null) => void): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      cb(snap.exists() ? ({ ...snap.data(), uid: snap.id } as UserProfile) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export function subscribeUserCollection<T extends { id: string }>(
  uid: string,
  subcol: string,
  cb: (items: T[]) => void,
  orderField?: string,
  desc = true
): Unsubscribe {
  const path = `users/${uid}/${subcol}`;
  const colRef = collection(db, 'users', uid, subcol);
  const q = orderField
    ? query(colRef, where('userId', '==', uid), orderBy(orderField, desc ? 'desc' : 'asc'))
    : query(colRef, where('userId', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
      cb(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function saveWorkout(uid: string, workout: Omit<Workout, 'id' | 'userId' | 'createdAt' | 'updatedAt'>, existingId?: string): Promise<string> {
  const id = existingId || makeSafeId('wrk');
  if (isGuestContext(uid)) return id;
  const path = `users/${uid}/workouts/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'workouts', id), {
        title: workout.title.slice(0, 120),
        dayOfWeek: workout.dayOfWeek,
        ...(workout.scheduledDate ? { scheduledDate: workout.scheduledDate.slice(0, 32) } : {}),
        type: workout.type,
        durationMin: Math.round(workout.durationMin),
        intensity: workout.intensity,
        status: workout.status,
        exercises: workout.exercises.slice(0, 30),
        ...(workout.notes !== undefined ? { notes: workout.notes.slice(0, 500) } : {}),
        ...(workout.reminderTime !== undefined ? { reminderTime: workout.reminderTime.slice(0, 16) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'workouts', id), {
        userId: uid,
        title: workout.title.slice(0, 120),
        dayOfWeek: workout.dayOfWeek,
        ...(workout.scheduledDate ? { scheduledDate: workout.scheduledDate.slice(0, 32) } : {}),
        type: workout.type,
        durationMin: Math.round(workout.durationMin),
        intensity: workout.intensity,
        status: workout.status,
        exercises: workout.exercises.slice(0, 30),
        notes: (workout.notes || '').slice(0, 500),
        reminderTime: (workout.reminderTime || '').slice(0, 16),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteUserDoc(uid: string, subcol: string, docId: string): Promise<void> {
  if (isGuestContext(uid)) return;
  const path = `users/${uid}/${subcol}/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, subcol, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function addActivityLog(uid: string, entry: Omit<ActivityLog, 'id' | 'userId' | 'createdAt'>): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = makeSafeId('act');
  const path = `users/${uid}/activityLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'activityLogs', id), {
      userId: uid,
      ...(entry.workoutId ? { workoutId: entry.workoutId.slice(0, 128) } : {}),
      workoutTitle: entry.workoutTitle.slice(0, 120),
      type: (entry.type || 'trening').slice(0, 40),
      durationMin: Math.max(1, Math.round(entry.durationMin)),
      caloriesBurned: Math.max(0, Math.round(entry.caloriesBurned)),
      rpe: Math.min(10, Math.max(1, Math.round(entry.rpe))),
      notes: (entry.notes || '').slice(0, 500),
      completedAt: entry.completedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveMealPlanDays(uid: string, days: Array<Omit<MealPlanDay, 'id' | 'userId'>>): Promise<void> {
  if (isGuestContext(uid)) return;
  try {
    const existingSnap = await getDocs(
      query(collection(db, 'users', uid, 'mealPlans'), where('userId', '==', uid))
    );
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);
    for (const d of days) {
      const safeDayIndex = Math.min(6, Math.max(0, Math.round(d.dayIndex)));
      const safeCalories = Math.min(8000, Math.max(1000, Math.round(d.targetCalories)));
      const key = `day_${safeDayIndex}`;
      const ref = doc(db, 'users', uid, 'mealPlans', key);
      if (existingIds.has(key)) {
        batch.update(ref, {
          dayIndex: safeDayIndex,
          dayName: (d.dayName || `Dzień ${safeDayIndex + 1}`).slice(0, 32),
          targetCalories: safeCalories,
          meals: d.meals.slice(0, 8),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(ref, {
          userId: uid,
          dayIndex: safeDayIndex,
          dayName: (d.dayName || `Dzień ${safeDayIndex + 1}`).slice(0, 32),
          targetCalories: safeCalories,
          meals: d.meals.slice(0, 8),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/mealPlans`);
  }
}

export async function updateSingleMealDay(uid: string, day: MealPlanDay): Promise<void> {
  if (isGuestContext(uid)) return;
  const path = `users/${uid}/mealPlans/${day.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'mealPlans', day.id), {
      dayIndex: day.dayIndex,
      dayName: day.dayName.slice(0, 32),
      targetCalories: Math.round(day.targetCalories),
      meals: day.meals.slice(0, 8),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function savePantryItem(
  uid: string,
  item: Omit<PantryItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = existingId || makeSafeId('pan');
  const path = `users/${uid}/pantryItems/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'pantryItems', id), {
        name: item.name.slice(0, 100),
        quantity: Number(item.quantity),
        unit: item.unit.slice(0, 24),
        category: item.category.slice(0, 48),
        status: item.status,
        ...(item.confidence !== undefined ? { confidence: Number(item.confidence) } : {}),
        source: item.source,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'pantryItems', id), {
        userId: uid,
        name: item.name.slice(0, 100),
        quantity: Number(item.quantity),
        unit: item.unit.slice(0, 24),
        category: item.category.slice(0, 48),
        status: item.status,
        confidence: item.confidence !== undefined ? Number(item.confidence) : 1,
        source: item.source,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function replaceShoppingList(
  uid: string,
  existingItems: ShoppingItem[],
  newItems: Array<Omit<ShoppingItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>
): Promise<void> {
  if (isGuestContext(uid)) return;
  const batch = writeBatch(db);
  for (const oldItem of existingItems) {
    if (oldItem.fromMealPlan) {
      batch.delete(doc(db, 'users', uid, 'shoppingList', oldItem.id));
    }
  }
  for (const item of newItems) {
    const id = makeSafeId('shp');
    batch.set(doc(db, 'users', uid, 'shoppingList', id), {
      userId: uid,
      name: item.name.slice(0, 100),
      quantityNeeded: Number(item.quantityNeeded),
      unit: item.unit.slice(0, 24),
      category: (item.category || 'Inne').slice(0, 48),
      checked: item.checked,
      fromMealPlan: Boolean(item.fromMealPlan),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/shoppingList`);
  }
}

export async function saveShoppingItem(
  uid: string,
  item: Omit<ShoppingItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = existingId || makeSafeId('shp');
  const path = `users/${uid}/shoppingList/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'shoppingList', id), {
        name: item.name.slice(0, 100),
        quantityNeeded: Number(item.quantityNeeded),
        unit: item.unit.slice(0, 24),
        category: (item.category || 'Inne').slice(0, 48),
        checked: item.checked,
        fromMealPlan: Boolean(item.fromMealPlan),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'shoppingList', id), {
        userId: uid,
        name: item.name.slice(0, 100),
        quantityNeeded: Number(item.quantityNeeded),
        unit: item.unit.slice(0, 24),
        category: (item.category || 'Inne').slice(0, 48),
        checked: item.checked,
        fromMealPlan: Boolean(item.fromMealPlan),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveYouTubePlaylist(
  uid: string,
  playlist: Omit<YouTubePlaylist, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = existingId || makeSafeId('pl');
  const path = `users/${uid}/playlists/${id}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'playlists', id), {
        name: playlist.name.slice(0, 80),
        category: playlist.category,
        videos: playlist.videos.slice(0, 50),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'playlists', id), {
        userId: uid,
        name: playlist.name.slice(0, 80),
        category: playlist.category,
        videos: playlist.videos.slice(0, 50),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function addCoachMessage(uid: string, msg: Omit<CoachMessage, 'id' | 'userId' | 'createdAt'>): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = makeSafeId('msg');
  const path = `users/${uid}/coachMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'coachMessages', id), {
      userId: uid,
      role: msg.role,
      content: msg.content.slice(0, 6000),
      ...(msg.voiceCommand ? { voiceCommand: msg.voiceCommand.slice(0, 120) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveWearableDevice(
  uid: string,
  device: Omit<WearableDevice, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<string> {
  const id = existingId || makeSafeId('dev');
  if (isGuestContext(uid)) return id;
  const path = `users/${uid}/devices/${id}`;
  const cleanPermissions = (device.permissions || []).filter((p) => typeof p === 'string' && p.length > 0).slice(0, 15);
  const validBattery =
    typeof device.batteryLevel === 'number' && Number.isFinite(device.batteryLevel)
      ? Math.min(100, Math.max(0, Math.round(device.batteryLevel)))
      : undefined;

  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'devices', id), {
        name: device.name.slice(0, 100),
        status: device.status,
        ...(validBattery !== undefined ? { batteryLevel: validBattery } : {}),
        ...(device.lastSyncAt ? { lastSyncAt: device.lastSyncAt.slice(0, 48) } : {}),
        permissions: cleanPermissions,
        ...(device.capabilities ? { capabilities: device.capabilities } : {}),
        supportsWatchSos: Boolean(device.supportsWatchSos),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'devices', id), {
        userId: uid,
        name: device.name.slice(0, 100),
        vendor: device.vendor,
        category: device.category,
        protocol: device.protocol,
        status: device.status,
        ...(validBattery !== undefined ? { batteryLevel: validBattery } : {}),
        ...(device.lastSyncAt ? { lastSyncAt: device.lastSyncAt.slice(0, 48) } : {}),
        permissions: cleanPermissions,
        ...(device.capabilities ? { capabilities: device.capabilities } : {}),
        supportsWatchSos: Boolean(device.supportsWatchSos),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return id;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function addWearableSample(
  uid: string,
  sample: Omit<WearableSample, 'id' | 'userId' | 'createdAt'>
): Promise<string> {
  const id = makeSafeId('smp');
  if (isGuestContext(uid)) return id;
  const path = `users/${uid}/wearableSamples/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'wearableSamples', id), {
      userId: uid,
      deviceId: sample.deviceId.slice(0, 128),
      deviceName: sample.deviceName.slice(0, 100),
      sourceType: sample.sourceType,
      ...(typeof sample.heartRateBpm === 'number'
        ? { heartRateBpm: Math.min(250, Math.max(25, Math.round(sample.heartRateBpm))) }
        : {}),
      ...(typeof sample.restingHrBpm === 'number'
        ? { restingHrBpm: Math.min(160, Math.max(25, Math.round(sample.restingHrBpm))) }
        : {}),
      ...(typeof sample.steps === 'number' ? { steps: Math.min(200000, Math.max(0, Math.round(sample.steps))) } : {}),
      ...(typeof sample.distanceKm === 'number'
        ? { distanceKm: Math.min(500, Math.max(0, Number(sample.distanceKm.toFixed(2)))) }
        : {}),
      ...(typeof sample.caloriesBurned === 'number'
        ? { caloriesBurned: Math.min(15000, Math.max(0, Math.round(sample.caloriesBurned))) }
        : {}),
      ...(typeof sample.activeMinutes === 'number'
        ? { activeMinutes: Math.min(1440, Math.max(0, Math.round(sample.activeMinutes))) }
        : {}),
      ...(typeof sample.sleepMinutes === 'number'
        ? { sleepMinutes: Math.min(1440, Math.max(0, Math.round(sample.sleepMinutes))) }
        : {}),
      ...(sample.sleepQuality ? { sleepQuality: sample.sleepQuality.slice(0, 32) } : {}),
      ...(typeof sample.hrvMs === 'number' ? { hrvMs: Math.min(300, Math.max(5, Math.round(sample.hrvMs))) } : {}),
      ...(typeof sample.recoveryScore === 'number'
        ? { recoveryScore: Math.min(100, Math.max(0, Math.round(sample.recoveryScore))) }
        : {}),
      ...(sample.hrZones ? { hrZones: sample.hrZones } : {}),
      recordedAt: sample.recordedAt.slice(0, 48),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function recordDeviceSyncLog(
  uid: string,
  log: Omit<SyncLog, 'id' | 'userId' | 'createdAt'>
): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = makeSafeId('syn');
  const path = `users/${uid}/syncLogs/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'syncLogs', id), {
      userId: uid,
      deviceId: log.deviceId.slice(0, 128),
      deviceName: log.deviceName.slice(0, 100),
      status: log.status,
      message: log.message.slice(0, 300),
      syncedAt: log.syncedAt.slice(0, 48),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function registerAuthSession(
  uid: string,
  sessionId: string,
  session: Omit<AuthSession, 'id' | 'userId' | 'createdAt'>
): Promise<void> {
  const safeSessionId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/authSessions/${safeSessionId}`;
  const ref = doc(db, 'users', uid, 'authSessions', safeSessionId);
  let op: OperationType = OperationType.GET;
  try {
    const existingSnap = await getDoc(ref);
    const safeLastActiveAt = (session.lastActiveAt || new Date().toISOString()).slice(0, 48);
    if (existingSnap.exists()) {
      if (existingSnap.data()?.revoked === true) {
        return;
      }
      op = OperationType.UPDATE;
      await updateDoc(ref, {
        twoFactorVerified: Boolean(session.twoFactorVerified),
        lastActiveAt: safeLastActiveAt,
      });
    } else {
      op = OperationType.CREATE;
      await setDoc(ref, {
        userId: uid,
        deviceLabel: (session.deviceLabel || 'Przeglądarka').slice(0, 120),
        ...(session.platform ? { platform: session.platform.slice(0, 64) } : {}),
        rememberDevice: Boolean(session.rememberDevice),
        twoFactorVerified: Boolean(session.twoFactorVerified),
        revoked: Boolean(session.revoked),
        lastActiveAt: safeLastActiveAt,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, op, path);
  }
}

export async function updateAuthSession(
  uid: string,
  sessionId: string,
  patch: Partial<Pick<AuthSession, 'twoFactorVerified' | 'revoked' | 'lastActiveAt'>>
): Promise<void> {
  const safeSessionId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const path = `users/${uid}/authSessions/${safeSessionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'authSessions', safeSessionId), {
      ...(patch.twoFactorVerified !== undefined ? { twoFactorVerified: patch.twoFactorVerified } : {}),
      ...(patch.revoked !== undefined ? { revoked: patch.revoked } : {}),
      ...(patch.lastActiveAt !== undefined ? { lastActiveAt: patch.lastActiveAt.slice(0, 48) } : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeOtherAuthSessions(uid: string, currentSessionId: string, sessions: AuthSession[]): Promise<void> {
  for (const s of sessions) {
    if (s.id !== currentSessionId && !s.revoked) {
      await updateAuthSession(uid, s.id, { revoked: true, lastActiveAt: new Date().toISOString() });
    }
  }
}

export async function saveEcosystemOrder(
  uid: string,
  order: Omit<EcosystemOrder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
  region: string
): Promise<void> {
  if (isGuestContext(uid)) return;
  const id = makeSafeId('ord');
  const path = `users/${uid}/orders/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'orders', id), {
      userId: uid,
      provider: order.provider,
      items: order.items.slice(0, 30),
      totalPln: Number(order.totalPln),
      deliveryAddress: order.deliveryAddress.slice(0, 200),
      status: order.status,
      mode: order.mode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const item of order.items) {
      const metricId = `${item.productId}_${region}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const metricRef = doc(db, 'demandMetrics', metricId);
      const qty = Math.max(1, Math.round(item.quantity));
      try {
        const metricSnap = await getDoc(metricRef);
        if (metricSnap.exists()) {
          await updateDoc(metricRef, {
            totalUnits: increment(qty),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(metricRef, {
            productId: item.productId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80),
            productName: item.name.slice(0, 120),
            category: item.category,
            region: region.slice(0, 60),
            totalUnits: qty,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking aggregate demand metric update
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cancelEcosystemOrder(uid: string, orderId: string): Promise<void> {
  if (isGuestContext(uid)) return;
  const path = `users/${uid}/orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'orders', orderId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncSosResponderOptIn(
  uid: string,
  displayName: string,
  regionLabel: string,
  optInActive: boolean
): Promise<void> {
  if (isGuestContext(uid)) return;
  const path = `sosContacts/${uid}`;
  try {
    const ref = doc(db, 'sosContacts', uid);
    const snap = await getDocs(query(collection(db, 'sosContacts'), where('userId', '==', uid)));
    if (snap.empty) {
      await setDoc(ref, {
        userId: uid,
        displayName: displayName.slice(0, 80),
        regionLabel: regionLabel.slice(0, 80),
        optInActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: displayName.slice(0, 80),
        regionLabel: regionLabel.slice(0, 80),
        optInActive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeOptInSosResponders(cb: (items: SosResponder[]) => void): Unsubscribe {
  const q = query(collection(db, 'sosContacts'), where('optInActive', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SosResponder)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'sosContacts')
  );
}

export function subscribeActiveSosAlerts(uid: string, cb: (alerts: SosAlert[]) => void): Unsubscribe {
  const q = query(collection(db, 'sosAlerts'), where('status', '==', 'active'));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SosAlert)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, `sosAlerts:${uid}`)
  );
}

export async function createSosAlert(
  uid: string,
  payload: Omit<SosAlert, 'id' | 'userId' | 'status' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = makeSafeId('sos');
  if (isGuestContext(uid)) return id;
  const path = `sosAlerts/${id}`;
  try {
    await setDoc(doc(db, 'sosAlerts', id), {
      userId: uid,
      reporterName: payload.reporterName.slice(0, 80),
      incidentType: payload.incidentType,
      description: (payload.description || '').slice(0, 500),
      locationConsentGranted: payload.locationConsentGranted,
      ...(payload.locationConsentGranted && payload.approximateLocation
        ? { approximateLocation: payload.approximateLocation.slice(0, 120) }
        : {}),
      ...(payload.sourceDevice ? { sourceDevice: payload.sourceDevice.slice(0, 100) } : {}),
      status: 'active',
      notifiedRespondersCount: Math.max(0, Math.round(payload.notifiedRespondersCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSosAlertStatus(alertId: string, status: 'cancelled' | 'resolved'): Promise<void> {
  if (isGuestContext()) return;
  const path = `sosAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'sosAlerts', alertId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeSystemConfig(cb: (cfg: SystemConfig | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'systemConfig', 'modules'),
    (snap) => {
      cb(snap.exists() ? (snap.data() as SystemConfig) : null);
    },
    (error) => handleFirestoreError(error, OperationType.GET, 'systemConfig/modules')
  );
}

export async function saveSystemConfig(adminUid: string, cfg: Omit<SystemConfig, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'systemConfig', 'modules'), {
      modulesEnabled: cfg.modulesEnabled,
      sosNotice: (cfg.sosNotice || '').slice(0, 400),
      announcement: (cfg.announcement || '').slice(0, 400),
      updatedBy: adminUid.slice(0, 128),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'systemConfig/modules');
  }
}

export function subscribeDemandMetrics(cb: (items: DemandMetric[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'demandMetrics'), where('totalUnits', '>=', 0)),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as DemandMetric)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'demandMetrics')
  );
}

export async function logAppError(uid: string, module: string, message: string, severity: 'info' | 'warning' | 'error'): Promise<void> {
  const id = makeSafeId('err');
  try {
    await setDoc(doc(db, 'errorLogs', id), {
      userId: uid,
      module: module.slice(0, 64),
      message: message.slice(0, 500),
      severity,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Avoid recursive error throws while logging errors
  }
}

export function subscribeAdminUsers(cb: (users: UserProfile[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      cb(snap.docs.map((d) => ({ ...d.data(), uid: d.id } as UserProfile)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'users')
  );
}

export function subscribeAdminErrorLogs(cb: (logs: ErrorLog[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'errorLogs'),
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...d.data() } as ErrorLog)));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'errorLogs')
  );
}

export async function setUserAdminRole(targetUid: string, targetEmail: string, makeAdmin: boolean, grantedByUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      role: makeAdmin ? 'admin' : 'user',
      updatedAt: serverTimestamp(),
    });
    if (makeAdmin) {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        email: targetEmail.slice(0, 160),
        grantedBy: grantedByUid.slice(0, 128),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', targetUid));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function deleteAllUserData(uid: string): Promise<void> {
  const subcollections = [
    'workouts',
    'activityLogs',
    'mealPlans',
    'pantryItems',
    'shoppingList',
    'playlists',
    'coachMessages',
    'orders',
    'devices',
    'wearableSamples',
    'syncLogs',
    'authSessions',
  ];

  try {
    for (const subcol of subcollections) {
      const snap = await getDocs(query(collection(db, 'users', uid, subcol), where('userId', '==', uid)));
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      if (!snap.empty) {
        await batch.commit();
      }
    }
    try {
      await deleteDoc(doc(db, 'sosContacts', uid));
    } catch {
      // Ignore if responder entry does not exist
    }
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
