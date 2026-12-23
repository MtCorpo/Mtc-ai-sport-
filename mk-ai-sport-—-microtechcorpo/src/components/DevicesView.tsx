import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Activity,
  AlertTriangle,
  Battery,
  Bell,
  Bluetooth,
  Camera,
  CheckCircle2,
  FileUp,
  Footprints,
  HeartPulse,
  ImageUp,
  Keyboard,
  Moon,
  PhoneCall,
  Plus,
  QrCode,
  ShieldAlert,
  Trash2,
  Watch,
  WifiOff,
  X,
} from 'lucide-react';
import {
  addWearableSample,
  createSosAlert,
  deleteUserDoc,
  recordDeviceSyncLog,
  saveWearableDevice,
  upsertUserProfile,
} from '../services/firestoreService';
import {
  ALL_WEARABLE_PERMISSIONS,
  connectBleWearableDevice,
  getVendorAdapter,
  isCameraQrAvailable,
  isWebBluetoothAvailable,
  parseWearableQrPayload,
  WEARABLE_ADAPTERS,
  type BleConnectionHandle,
  type ParsedQrWearable,
} from '../services/wearableService';
import type {
  SosResponder,
  SyncLog,
  UserProfile,
  WatchNotificationSettings,
  WearableCategory,
  WearableDevice,
  WearableSample,
  WearableVendor,
} from '../types';

interface DevicesViewProps {
  profile: UserProfile;
  devices: WearableDevice[];
  samples: WearableSample[];
  syncLogs: SyncLog[];
  optInResponders: SosResponder[];
}

const CATEGORIES: WearableCategory[] = [
  'Smartwatch',
  'Smartband',
  'Zegarek sportowy',
  'Opaska fitness',
  'Czujnik tętna',
  'Monitor aktywności',
];

const QR_PERMISSION_TAG = 'Parowanie QR';
const BLE_PERMISSION_TAG = 'Bluetooth BLE';

export const DevicesView: React.FC<DevicesViewProps> = ({
  profile,
  devices,
  samples,
  syncLogs,
  optInResponders,
}) => {
  const [activeTab, setActiveTab] = useState<'devices' | 'telemetry' | 'sync_alerts' | 'watch_sos'>('devices');
  const [bleSupported] = useState<boolean>(isWebBluetoothAvailable());
  const [cameraSupported] = useState<boolean>(isCameraQrAvailable());
  const [liveBleHandle, setLiveBleHandle] = useState<BleConnectionHandle | null>(null);
  const [liveBleDeviceId, setLiveBleDeviceId] = useState<string | null>(null);
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const [connectingBleMode, setConnectingBleMode] = useState<'heart_rate' | 'all' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // QR Scanner Panel State
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [qrInputMode, setQrInputMode] = useState<'camera' | 'image' | 'manual'>('camera');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualQrText, setManualQrText] = useState('');
  const [qrTargetDevice, setQrTargetDevice] = useState<WearableDevice | null>(null);
  const [decodedQr, setDecodedQr] = useState<ParsedQrWearable | null>(null);
  const [qrEditName, setQrEditName] = useState('');
  const [qrEditVendor, setQrEditVendor] = useState<WearableVendor>('Xiaomi');
  const [qrEditCategory, setQrEditCategory] = useState<WearableCategory>('Smartband');
  const [qrPermissions, setQrPermissions] = useState<string[]>([
    'Tętno (BPM)',
    'Kroki i dystans',
    'Powiadomienia na zegarek',
  ]);
  const [savingQrDevice, setSavingQrDevice] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  // Add New Device Manual Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [newVendor, setNewVendor] = useState<WearableVendor>('Xiaomi');
  const [newCategory, setNewCategory] = useState<WearableCategory>('Smartband');
  const [newName, setNewName] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([
    'Tętno (BPM)',
    'Kroki i dystans',
    'Powiadomienia na zegarek',
  ]);

  // Manual / File Export Import
  const [importDeviceId, setImportDeviceId] = useState<string>(devices[0]?.id || '');
  const [impHr, setImpHr] = useState<string>('');
  const [impRestingHr, setImpRestingHr] = useState<string>('');
  const [impSteps, setImpSteps] = useState<string>('');
  const [impDistance, setImpDistance] = useState<string>('');
  const [impCalories, setImpCalories] = useState<string>('');
  const [impActiveMin, setImpActiveMin] = useState<string>('');
  const [impSleepMin, setImpSleepMin] = useState<string>('');
  const [impHrv, setImpHrv] = useState<string>('');
  const [impRecovery, setImpRecovery] = useState<string>('');
  const [savingImport, setSavingImport] = useState(false);

  // Sync & Watch Notifications Settings
  const [syncIntervalMin, setSyncIntervalMin] = useState<number>(profile.wearableSyncIntervalMin ?? 15);
  const [watchNotif, setWatchNotif] = useState<WatchNotificationSettings>(
    profile.watchNotifications || {
      workoutReminders: true,
      hydrationReminders: true,
      workoutCompletion: true,
      activityAlerts: true,
      sosAlerts: true,
    }
  );
  const [browserNotifPermission, setBrowserNotifPermission] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [savingSettings, setSavingSettings] = useState(false);

  // Watch SOS Trigger state
  const [watchSosDeviceId, setWatchSosDeviceId] = useState<string>('');
  const [watchSosConfirmOpen, setWatchSosConfirmOpen] = useState(false);
  const [watchSosSending, setWatchSosSending] = useState(false);

  const bleLastSavedAtRef = useRef<number>(0);
  const devicesRef = useRef<WearableDevice[]>(devices);
  devicesRef.current = devices;

  useEffect(() => {
    if (!importDeviceId && devices.length > 0) {
      setImportDeviceId(devices[0].id);
    }
    if (!watchSosDeviceId && devices.length > 0) {
      const sosCapable = devices.find((d) => d.supportsWatchSos);
      if (sosCapable) setWatchSosDeviceId(sosCapable.id);
    }
  }, [devices, importDeviceId, watchSosDeviceId]);

  useEffect(() => {
    const adapter = getVendorAdapter(newVendor);
    setNewCategory(adapter.defaultCategory);
    if (!newName.trim() || WEARABLE_ADAPTERS.some((a) => a.exampleModels.includes(newName))) {
      setNewName(adapter.exampleModels[0] || `${newVendor} Wearable`);
    }
  }, [newVendor]);

  const stopCameraStream = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const applyDecodedQr = useCallback(
    (rawPayload: string) => {
      const parsed = parseWearableQrPayload(rawPayload);
      stopCameraStream();
      setDecodedQr(parsed);
      setCameraError(null);
      setQrEditName(qrTargetDevice?.name || parsed.name);
      setQrEditVendor(qrTargetDevice?.vendor || parsed.vendor);
      setQrEditCategory(qrTargetDevice?.category || parsed.category);
      if (qrTargetDevice) {
        setQrPermissions(
          qrTargetDevice.permissions.filter((p) => p !== QR_PERMISSION_TAG && p !== BLE_PERMISSION_TAG)
        );
      } else {
        setQrPermissions([
          'Tętno (BPM)',
          'Kroki i dystans',
          'Powiadomienia na zegarek',
          ...(parsed.supportsWatchSos ? ['Wyzwalacz SOS z zegarka'] : []),
        ]);
      }
    },
    [qrTargetDevice, stopCameraStream]
  );

  const startCameraScanner = useCallback(async () => {
    setCameraError(null);
    if (!isCameraQrAvailable()) {
      setCameraError(
        'Brak dostępu do kamery w tej przeglądarce. Wybierz zakładkę „Zdjęcie kodu QR” lub „Wklej kod QR / MAC”.'
      );
      return;
    }
    try {
      stopCameraStream();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      video.setAttribute('playsinline', 'true');
      await video.play();
      setCameraActive(true);

      const scanFrame = () => {
        const v = videoRef.current;
        const c = canvasRef.current;
        if (!v || !c || !streamRef.current) return;
        if (v.readyState === v.HAVE_ENOUGH_DATA && v.videoWidth > 0 && v.videoHeight > 0) {
          c.width = v.videoWidth;
          c.height = v.videoHeight;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const imageData = ctx.getImageData(0, 0, c.width, c.height);
            const code = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (code?.data?.trim()) {
              applyDecodedQr(code.data);
              return;
            }
          }
        }
        rafRef.current = requestAnimationFrame(scanFrame);
      };

      rafRef.current = requestAnimationFrame(scanFrame);
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Odmówiono uprawnień do kamery. Zezwól na dostęp do kamery w ustawieniach przeglądarki lub wgraj zdjęcie kodu QR.'
          : err instanceof Error && err.name === 'NotFoundError'
            ? 'Nie wykryto kamery w urządzeniu. Użyj zdjęcia kodu QR lub wklej kod ręcznie.'
            : 'Nie udało się uruchomić kamery do skanowania QR. Możesz wgrać zdjęcie kodu QR lub wpisać go ręcznie.';
      setCameraError(msg);
      stopCameraStream();
    }
  }, [applyDecodedQr, stopCameraStream]);

  useEffect(() => {
    if (showQrScanner && qrInputMode === 'camera' && !decodedQr) {
      startCameraScanner();
    } else {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [showQrScanner, qrInputMode, decodedQr, startCameraScanner, stopCameraStream]);

  const openQrScanner = (targetDevice?: WearableDevice) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setShowAddForm(false);
    setQrTargetDevice(targetDevice || null);
    setDecodedQr(null);
    setManualQrText('');
    setCameraError(null);
    setQrInputMode(cameraSupported ? 'camera' : 'image');
    setShowQrScanner(true);
    setActiveTab('devices');
  };

  const closeQrScanner = () => {
    stopCameraStream();
    setShowQrScanner(false);
    setDecodedQr(null);
    setQrTargetDevice(null);
    setCameraError(null);
  };

  const handleDecodeQrFromFile = async (file: File | undefined) => {
    if (!file) return;
    setCameraError(null);
    setErrorMessage(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Nie udało się odczytać pliku obrazu.'));
        reader.readAsDataURL(file);
      });

      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Nieprawidłowy format obrazu.'));
        el.src = dataUrl;
      });

      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const offscreen = document.createElement('canvas');
      offscreen.width = width;
      offscreen.height = height;
      const ctx = offscreen.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Nie udało się zainicjować dekodera obrazu QR.');
      ctx.drawImage(img, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (!code?.data?.trim()) {
        setCameraError(
          'Nie rozpoznano kodu QR na zdjęciu. Upewnij się, że cały kod QR z ekranu zegarka lub opaski jest ostry i dobrze oświetlony.'
        );
        return;
      }
      applyDecodedQr(code.data);
    } catch (err) {
      setCameraError(err instanceof Error ? err.message : 'Błąd podczas dekodowania zdjęcia QR.');
    }
  };

  const handleManualQrDecode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQrText.trim()) {
      setCameraError('Wklej treść kodu QR, link parowania lub adres MAC urządzenia.');
      return;
    }
    applyDecodedQr(manualQrText);
  };

  const mergePairingPermissions = (base: string[], tags: string[]): string[] => {
    const merged = Array.from(new Set([...base, ...tags]));
    return merged.slice(0, 15);
  };

  const handleConnectBluetooth = async (
    mode: 'heart_rate' | 'all',
    existingDevice?: WearableDevice,
    qrMeta?: { parsed: ParsedQrWearable; customName: string; vendor: WearableVendor; category: WearableCategory; perms: string[] }
  ) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setConnectingBleMode(mode);

    try {
      const targetDeviceName = qrMeta?.customName || existingDevice?.name || 'Urządzenie Bluetooth BLE';
      let persistedDeviceId = existingDevice?.id || '';

      const handle = await connectBleWearableDevice({
        mode,
        onHeartRate: async (bpm) => {
          setLiveBpm(bpm);
          const now = Date.now();
          if (persistedDeviceId && now - bleLastSavedAtRef.current >= 15000) {
            bleLastSavedAtRef.current = now;
            await addWearableSample(profile.uid, {
              deviceId: persistedDeviceId,
              deviceName: targetDeviceName || handle.deviceName,
              sourceType: 'ble_live',
              heartRateBpm: bpm,
              recordedAt: new Date().toISOString(),
            });
          }
        },
        onDisconnect: async () => {
          setLiveBleHandle(null);
          setLiveBleDeviceId(null);
          setLiveBpm(null);
          if (persistedDeviceId) {
            const dev = devicesRef.current.find((d) => d.id === persistedDeviceId);
            if (dev) {
              await saveWearableDevice(
                profile.uid,
                {
                  ...dev,
                  status: 'disconnected',
                },
                persistedDeviceId
              );
              await recordDeviceSyncLog(profile.uid, {
                deviceId: persistedDeviceId,
                deviceName: dev.name,
                status: 'connection_lost',
                message: 'Połączenie Bluetooth BLE zostało przerwane (urządzenie poza zasięgiem lub wyłączone).',
                syncedAt: new Date().toISOString(),
              });
            }
          }
        },
      });

      const resolvedVendor: WearableVendor =
        qrMeta?.vendor ||
        existingDevice?.vendor ||
        (mode === 'all' ? parseWearableQrPayload(handle.deviceName).vendor : 'BLE Standard');
      const adapter = getVendorAdapter(resolvedVendor);
      const resolvedCategory: WearableCategory =
        qrMeta?.category ||
        existingDevice?.category ||
        (mode === 'heart_rate' ? 'Czujnik tętna' : parseWearableQrPayload(handle.deviceName).category);
      const resolvedName = (qrMeta?.customName.trim() || existingDevice?.name || handle.deviceName).slice(0, 100);
      const basePerms = qrMeta?.perms || existingDevice?.permissions || ['Tętno (BPM)'];
      const pairingTags = qrMeta ? [QR_PERMISSION_TAG, BLE_PERMISSION_TAG] : [BLE_PERMISSION_TAG];
      const finalPermissions = mergePairingPermissions(basePerms, pairingTags);

      persistedDeviceId = await saveWearableDevice(
        profile.uid,
        {
          name: resolvedName,
          vendor: resolvedVendor,
          category: resolvedCategory,
          protocol: 'Web Bluetooth BLE',
          status: 'connected',
          ...(handle.batteryLevel !== undefined
            ? { batteryLevel: handle.batteryLevel }
            : existingDevice?.batteryLevel !== undefined
              ? { batteryLevel: existingDevice.batteryLevel }
              : {}),
          lastSyncAt: new Date().toISOString(),
          permissions: finalPermissions,
          capabilities: existingDevice?.capabilities || adapter.capabilities,
          supportsWatchSos:
            (existingDevice?.capabilities || adapter.capabilities).supportsWatchSos &&
            finalPermissions.includes('Wyzwalacz SOS z zegarka'),
        },
        existingDevice?.id
      );

      const qrInfoPart = qrMeta?.parsed.macAddress ? ` (QR MAC: ${qrMeta.parsed.macAddress})` : qrMeta ? ' (kod QR)' : '';
      const streamInfo = handle.hasHeartRateStream
        ? 'aktywny strumień tętna GATT 0x180D'
        : 'połączono GATT bez strumienia tętna 0x180D — włącz „Transmituj tętno” na zegarku dla BPM na żywo';

      await recordDeviceSyncLog(profile.uid, {
        deviceId: persistedDeviceId,
        deviceName: resolvedName,
        status: 'success',
        message: `Połączono przez Bluetooth BLE${qrInfoPart}: ${streamInfo}.`.slice(0, 295),
        syncedAt: new Date().toISOString(),
      });

      setLiveBleHandle(handle);
      setLiveBleDeviceId(persistedDeviceId);
      if (qrMeta) {
        closeQrScanner();
      }
      setStatusMessage(
        handle.hasHeartRateStream
          ? `Połączono z „${resolvedName}” przez Bluetooth BLE — aktywny odczyt tętna na żywo.`
          : `Połączono z „${resolvedName}” przez Bluetooth BLE${handle.batteryLevel !== undefined ? ` (bateria ${handle.batteryLevel}%)` : ''}. Urządzenie nie nadaje standardowego profilu tętna 0x180D — włącz w zegarku transmisję tętna BLE lub importuj pełne dane w zakładce „Dane sportowe”.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nie udało się sparować urządzenia przez Bluetooth BLE.';
      setErrorMessage(msg);
      if (existingDevice) {
        await recordDeviceSyncLog(profile.uid, {
          deviceId: existingDevice.id,
          deviceName: existingDevice.name,
          status: 'error',
          message: msg.slice(0, 280),
          syncedAt: new Date().toISOString(),
        });
      }
    } finally {
      setConnectingBleMode(null);
    }
  };

  const handleSaveQrOnly = async () => {
    if (!decodedQr) return;
    setSavingQrDevice(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const adapter = getVendorAdapter(qrEditVendor);
      const finalName = (qrEditName.trim() || decodedQr.name).slice(0, 100);
      const finalPermissions = mergePairingPermissions(qrPermissions, [QR_PERMISSION_TAG]);

      const devId = await saveWearableDevice(
        profile.uid,
        {
          name: finalName,
          vendor: qrEditVendor,
          category: qrEditCategory,
          protocol: 'Web Bluetooth BLE',
          status: 'disconnected',
          ...(qrTargetDevice?.batteryLevel !== undefined ? { batteryLevel: qrTargetDevice.batteryLevel } : {}),
          ...(qrTargetDevice?.lastSyncAt ? { lastSyncAt: qrTargetDevice.lastSyncAt } : {}),
          permissions: finalPermissions,
          capabilities: adapter.capabilities,
          supportsWatchSos:
            adapter.capabilities.supportsWatchSos && finalPermissions.includes('Wyzwalacz SOS z zegarka'),
        },
        qrTargetDevice?.id
      );

      const detail = decodedQr.macAddress
        ? `MAC ${decodedQr.macAddress}`
        : decodedQr.pairingToken
          ? `ID ${decodedQr.pairingToken.slice(0, 32)}`
          : `format ${decodedQr.sourceFormat}`;

      await recordDeviceSyncLog(profile.uid, {
        deviceId: devId,
        deviceName: finalName,
        status: 'success',
        message: `Zeskanowano kod QR (${detail}). Gotowe do połączenia przez Bluetooth BLE.`.slice(0, 295),
        syncedAt: new Date().toISOString(),
      });

      closeQrScanner();
      setStatusMessage(
        `Zapisano urządzenie „${finalName}” z kodu QR. Kliknij „Połącz Bluetooth”, aby nawiązać transmisję BLE.`
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Nie udało się zapisać urządzenia z kodu QR.');
    } finally {
      setSavingQrDevice(false);
    }
  };

  const handleDisconnectDevice = async (dev: WearableDevice) => {
    if (liveBleHandle && (!liveBleDeviceId || liveBleDeviceId === dev.id)) {
      liveBleHandle.disconnect();
      setLiveBleHandle(null);
      setLiveBleDeviceId(null);
      setLiveBpm(null);
    }
    await saveWearableDevice(
      profile.uid,
      {
        ...dev,
        status: 'disconnected',
      },
      dev.id
    );
    await recordDeviceSyncLog(profile.uid, {
      deviceId: dev.id,
      deviceName: dev.name,
      status: 'connection_lost',
      message: 'Urządzenie rozłączone ręcznie przez użytkownika.',
      syncedAt: new Date().toISOString(),
    });
  };

  const handleAddConfiguredDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const adapter = getVendorAdapter(newVendor);
    const finalName = (newName.trim() || adapter.exampleModels[0]).slice(0, 100);
    const finalPermissions = mergePairingPermissions(selectedPermissions, [BLE_PERMISSION_TAG]);

    const devId = await saveWearableDevice(profile.uid, {
      name: finalName,
      vendor: newVendor,
      category: newCategory,
      protocol: 'Web Bluetooth BLE',
      status: 'disconnected',
      permissions: finalPermissions,
      capabilities: adapter.capabilities,
      supportsWatchSos:
        adapter.capabilities.supportsWatchSos && finalPermissions.includes('Wyzwalacz SOS z zegarka'),
    });

    await recordDeviceSyncLog(profile.uid, {
      deviceId: devId,
      deviceName: finalName,
      status: 'success',
      message: 'Dodano urządzenie ręcznie — gotowe do sparowania przez Skaner QR lub Bluetooth BLE.',
      syncedAt: new Date().toISOString(),
    });

    setShowAddForm(false);
    setStatusMessage(
      `Dodano „${finalName}” do Twoich urządzeń. Sparuj je teraz przez „Połącz Bluetooth” lub „Skanuj QR”.`
    );
  };

  const handleImportSample = async (e: React.FormEvent) => {
    e.preventDefault();
    const dev = devices.find((d) => d.id === importDeviceId);
    if (!dev) {
      setErrorMessage('Najpierw dodaj lub wybierz urządzenie docelowe.');
      return;
    }
    const hasAnyValue = [
      impHr,
      impRestingHr,
      impSteps,
      impDistance,
      impCalories,
      impActiveMin,
      impSleepMin,
      impHrv,
      impRecovery,
    ].some((v) => v.trim() !== '');
    if (!hasAnyValue) {
      setErrorMessage('Wpisz co najmniej jeden rzeczywisty parametr odczytany z urządzenia lub aplikacji producenta.');
      return;
    }

    setSavingImport(true);
    setErrorMessage(null);
    try {
      await addWearableSample(profile.uid, {
        deviceId: dev.id,
        deviceName: dev.name,
        sourceType: 'user_import',
        ...(impHr.trim() !== '' ? { heartRateBpm: Number(impHr) } : {}),
        ...(impRestingHr.trim() !== '' ? { restingHrBpm: Number(impRestingHr) } : {}),
        ...(impSteps.trim() !== '' ? { steps: Number(impSteps) } : {}),
        ...(impDistance.trim() !== '' ? { distanceKm: Number(impDistance) } : {}),
        ...(impCalories.trim() !== '' ? { caloriesBurned: Number(impCalories) } : {}),
        ...(impActiveMin.trim() !== '' ? { activeMinutes: Number(impActiveMin) } : {}),
        ...(impSleepMin.trim() !== '' ? { sleepMinutes: Number(impSleepMin) } : {}),
        ...(impHrv.trim() !== '' ? { hrvMs: Number(impHrv) } : {}),
        ...(impRecovery.trim() !== '' ? { recoveryScore: Number(impRecovery) } : {}),
        recordedAt: new Date().toISOString(),
      });
      await saveWearableDevice(
        profile.uid,
        {
          ...dev,
          lastSyncAt: new Date().toISOString(),
        },
        dev.id
      );
      await recordDeviceSyncLog(profile.uid, {
        deviceId: dev.id,
        deviceName: dev.name,
        status: 'success',
        message: 'Zapisano zaimportowany odczyt sportowy użytkownika.',
        syncedAt: new Date().toISOString(),
      });
      setImpHr('');
      setImpRestingHr('');
      setImpSteps('');
      setImpDistance('');
      setImpCalories('');
      setImpActiveMin('');
      setImpSleepMin('');
      setImpHrv('');
      setImpRecovery('');
      setStatusMessage('Zapisano odczyt z urządzenia — AI Trener oraz Dashboard uwzględniają już te dane.');
    } finally {
      setSavingImport(false);
    }
  };

  const handleJsonCsvImport = async (file: File | undefined) => {
    if (!file) return;
    const dev = devices.find((d) => d.id === importDeviceId) || devices[0];
    if (!dev) {
      setErrorMessage('Dodaj urządzenie przed zaimportowaniem pliku.');
      return;
    }
    try {
      const text = await file.text();
      let importedCount = 0;
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text) as Record<string, unknown> | Array<Record<string, unknown>>;
        const rows = Array.isArray(parsed) ? parsed.slice(0, 10) : [parsed];
        for (const r of rows) {
          await addWearableSample(profile.uid, {
            deviceId: dev.id,
            deviceName: dev.name,
            sourceType: 'user_import',
            ...(typeof r.heartRateBpm === 'number' ? { heartRateBpm: r.heartRateBpm } : {}),
            ...(typeof r.restingHrBpm === 'number' ? { restingHrBpm: r.restingHrBpm } : {}),
            ...(typeof r.steps === 'number' ? { steps: r.steps } : {}),
            ...(typeof r.distanceKm === 'number' ? { distanceKm: r.distanceKm } : {}),
            ...(typeof r.caloriesBurned === 'number' ? { caloriesBurned: r.caloriesBurned } : {}),
            ...(typeof r.activeMinutes === 'number' ? { activeMinutes: r.activeMinutes } : {}),
            ...(typeof r.sleepMinutes === 'number' ? { sleepMinutes: r.sleepMinutes } : {}),
            ...(typeof r.hrvMs === 'number' ? { hrvMs: r.hrvMs } : {}),
            ...(typeof r.recoveryScore === 'number' ? { recoveryScore: r.recoveryScore } : {}),
            recordedAt: typeof r.recordedAt === 'string' ? r.recordedAt : new Date().toISOString(),
          });
          importedCount += 1;
        }
      } else {
        const lines = text.trim().split(/\r?\n/);
        if (lines.length >= 2) {
          const headers = lines[0].split(',').map((h) => h.trim());
          for (const line of lines.slice(1, 11)) {
            const cols = line.split(',').map((c) => c.trim());
            const rec: Record<string, string> = {};
            headers.forEach((h, idx) => {
              rec[h] = cols[idx] ?? '';
            });
            await addWearableSample(profile.uid, {
              deviceId: dev.id,
              deviceName: dev.name,
              sourceType: 'user_import',
              ...(rec.heartRateBpm ? { heartRateBpm: Number(rec.heartRateBpm) } : {}),
              ...(rec.restingHrBpm ? { restingHrBpm: Number(rec.restingHrBpm) } : {}),
              ...(rec.steps ? { steps: Number(rec.steps) } : {}),
              ...(rec.distanceKm ? { distanceKm: Number(rec.distanceKm) } : {}),
              ...(rec.caloriesBurned ? { caloriesBurned: Number(rec.caloriesBurned) } : {}),
              ...(rec.activeMinutes ? { activeMinutes: Number(rec.activeMinutes) } : {}),
              ...(rec.sleepMinutes ? { sleepMinutes: Number(rec.sleepMinutes) } : {}),
              ...(rec.hrvMs ? { hrvMs: Number(rec.hrvMs) } : {}),
              ...(rec.recoveryScore ? { recoveryScore: Number(rec.recoveryScore) } : {}),
              recordedAt: rec.recordedAt || new Date().toISOString(),
            });
            importedCount += 1;
          }
        }
      }
      setStatusMessage(`Zaimportowano ${importedCount} rekordów pomiarowych z pliku ${file.name}.`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Nie udało się odczytać pliku pomiarowego.');
    }
  };

  const handleSaveSyncAndWatchNotif = async () => {
    setSavingSettings(true);
    try {
      await upsertUserProfile(
        profile.uid,
        profile.email,
        {
          wearableSyncIntervalMin: syncIntervalMin,
          watchNotifications: watchNotif,
        },
        false
      );
      setStatusMessage('Zapisano ustawienia synchronizacji oraz powiadomień na smartwatch.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof Notification === 'undefined') {
      setBrowserNotifPermission('unsupported');
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserNotifPermission(perm);
  };

  const handleTriggerWatchSos = async () => {
    const dev = devices.find((d) => d.id === watchSosDeviceId);
    if (!dev || !dev.supportsWatchSos) return;
    setWatchSosSending(true);
    try {
      await createSosAlert(profile.uid, {
        reporterName: profile.displayName,
        incidentType: 'kontuzja',
        description: `Alert SOS wyzwolony przez moduł zegarka (${dev.name}). Wymaga weryfikacji bezpieczeństwa.`,
        locationConsentGranted: Boolean(profile.privacySettings?.shareSosLocation),
        ...(profile.privacySettings?.shareSosLocation && profile.privacySettings?.sosRegionLabel
          ? { approximateLocation: `${profile.privacySettings.sosRegionLabel} (Obszar z profilu)` }
          : {}),
        sourceDevice: dev.name,
        notifiedRespondersCount: optInResponders.filter((r) => r.userId !== profile.uid).length,
      });
      setWatchSosConfirmOpen(false);
      setStatusMessage(`Wysłano alert SOS z zegarka ${dev.name}. W sytuacji zagrożenia życia zadzwoń pod 112.`);
    } finally {
      setWatchSosSending(false);
    }
  };

  const latestSample = samples[0] || null;
  const activeDeviceForTelemetry = devices.find((d) => d.id === latestSample?.deviceId) || devices[0] || null;
  const sosCompatibleDevices = devices.filter((d) => d.supportsWatchSos);
  const inputCls =
    'w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3 py-2 text-xs text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none transition-colors';
  const inputLgCls =
    'w-full rounded-xl bg-[#F2F4F8] border border-[#B9C3D1] px-3.5 py-2.5 text-sm text-[#0B162C] placeholder:text-[#8B97AA] focus:bg-white focus:border-[#0F2E5C] focus:outline-none transition-colors';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F2E5C] uppercase tracking-wider">Smart Wearable Connect</p>
          <h1 className="font-display text-2xl font-bold text-[#0B162C]">Moje urządzenia i telemetria sportowa</h1>
          <p className="text-sm text-[#5E6C82]">
            Łącz smartwatche, smartbandy i czujniki tętna przez <strong className="text-[#0B162C]">Skaner QR</strong> oraz{' '}
            <strong className="text-[#0B162C]">Bluetooth (BLE)</strong>. Platforma prezentuje wyłącznie rzeczywiste lub zaimportowane odczyty.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => openQrScanner()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] transition-colors cursor-pointer whitespace-nowrap shadow-xs"
          >
            <QrCode className="w-4 h-4" />
            <span>Skanuj kod QR</span>
          </button>
          <button
            type="button"
            disabled={connectingBleMode !== null}
            onClick={() => handleConnectBluetooth('all')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] text-[#091D3A] font-semibold text-xs hover:bg-[#DAE2EE] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <Bluetooth className="w-4 h-4 text-[#0F2E5C]" />
            <span>{connectingBleMode === 'all' ? 'Wyszukiwanie...' : 'Połącz przez Bluetooth'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeQrScanner();
              setShowAddForm((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#0B162C] hover:border-[#0F2E5C] hover:text-[#0F2E5C] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#0F2E5C]" />
            <span>Dodaj ręcznie</span>
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-white border border-[#C9D1DC] w-fit shadow-[0_2px_8px_rgba(11,22,44,0.03)]">
        {[
          { id: 'devices', label: `Urządzenia (${devices.length})` },
          { id: 'telemetry', label: 'Dane sportowe' },
          { id: 'sync_alerts', label: 'Synchronizacja i powiadomienia' },
          { id: 'watch_sos', label: 'SOS na smartwatchu' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id as typeof activeTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === t.id
                ? 'bg-[#0F2E5C] text-white'
                : 'text-[#435166] hover:text-[#0B162C] hover:bg-[#F2F4F8]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {statusMessage && (
        <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] px-4 py-3 text-xs text-[#166534] font-medium flex items-start justify-between gap-3">
          <span>{statusMessage}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-[#15803D] hover:text-[#14532D] cursor-pointer"
            aria-label="Zamknij komunikat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {errorMessage && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] font-medium flex items-start justify-between gap-3">
          <span>{errorMessage}</span>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-[#DC2626] hover:text-[#991B1B] cursor-pointer"
            aria-label="Zamknij błąd"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Live Web Bluetooth Stream Banner */}
      {liveBleHandle && (
        <div className="bg-white border-2 border-[#0F2E5C] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4 shadow-[0_4px_14px_rgba(15,46,92,0.14)]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C] shrink-0">
              {liveBleHandle.hasHeartRateStream ? <HeartPulse className="w-6 h-6" /> : <Bluetooth className="w-6 h-6" />}
            </div>
            <div>
              <p className="text-xs font-semibold text-[#0F2E5C]">
                {liveBleHandle.hasHeartRateStream
                  ? 'Aktywny strumień Bluetooth BLE (tętno na żywo)'
                  : 'Aktywne połączenie Bluetooth BLE (GATT)'}
              </p>
              <p className="text-sm font-bold text-[#0B162C]">
                {liveBleHandle.deviceName} · Bateria:{' '}
                {liveBleHandle.batteryLevel !== undefined ? `${liveBleHandle.batteryLevel}%` : 'Brak usługi baterii'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {liveBleHandle.hasHeartRateStream ? (
              <div className="px-4 py-2 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] font-mono tabular-nums text-2xl font-bold text-[#091D3A]">
                {liveBpm !== null ? `${liveBpm} BPM` : 'Oczekiwanie...'}
              </div>
            ) : (
              <span className="px-3 py-1.5 rounded-lg bg-[#EAF7EE] border border-[#BBF7D0] text-xs font-semibold text-[#15803D]">
                Połączono BLE
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                const matched = devices.find((d) => d.id === liveBleDeviceId);
                if (matched) {
                  void handleDisconnectDevice(matched);
                } else {
                  liveBleHandle.disconnect();
                  setLiveBleHandle(null);
                  setLiveBleDeviceId(null);
                  setLiveBpm(null);
                }
              }}
              className="px-3.5 py-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#26344B] hover:bg-[#D8DFE8] cursor-pointer"
            >
              Rozłącz Bluetooth
            </button>
          </div>
        </div>
      )}

      {/* Interactive QR Code Scanner Panel */}
      {showQrScanner && (
        <div className="bg-white border-2 border-[#0F2E5C]/60 rounded-2xl p-6 space-y-5 shadow-[0_6px_24px_rgba(11,22,44,0.08)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F2E5C] text-white flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B162C]">
                  {qrTargetDevice
                    ? `Skaner QR — powiąż z „${qrTargetDevice.name}”`
                    : 'Skaner QR dla smartwatcha / smartbanda'}
                </h2>
                <p className="text-xs text-[#5E6C82]">
                  Zeskanuj kod QR z ekranu parowania zegarka, opaski, pudełka lub aplikacji producenta, a następnie połącz przez Bluetooth.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeQrScanner}
              className="p-2 rounded-xl text-[#5E6C82] hover:text-[#0B162C] hover:bg-[#F2F4F8] cursor-pointer"
              aria-label="Zamknij skaner QR"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {!decodedQr ? (
            <>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    setQrInputMode('camera');
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    qrInputMode === 'camera'
                      ? 'bg-[#E9EEF5] border-[#0F2E5C] text-[#091D3A]'
                      : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166] hover:text-[#0B162C]'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>Kamera na żywo</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    setQrInputMode('image');
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    qrInputMode === 'image'
                      ? 'bg-[#E9EEF5] border-[#0F2E5C] text-[#091D3A]'
                      : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166] hover:text-[#0B162C]'
                  }`}
                >
                  <ImageUp className="w-4 h-4" />
                  <span>Zdjęcie kodu QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCameraError(null);
                    setQrInputMode('manual');
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    qrInputMode === 'manual'
                      ? 'bg-[#E9EEF5] border-[#0F2E5C] text-[#091D3A]'
                      : 'bg-[#F2F4F8] border-[#C9D1DC] text-[#435166] hover:text-[#0B162C]'
                  }`}
                >
                  <Keyboard className="w-4 h-4" />
                  <span>Wklej kod QR / MAC</span>
                </button>
              </div>

              {cameraError && (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
                  {cameraError}
                </div>
              )}

              {qrInputMode === 'camera' && (
                <div className="space-y-3">
                  <div className="relative rounded-2xl overflow-hidden bg-[#08172E] aspect-video max-h-[340px] w-full flex items-center justify-center border border-[#2A3F5F]">
                    <video
                      ref={videoRef}
                      muted
                      playsInline
                      className="w-full h-full object-cover"
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {/* Scanning reticle */}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div className="w-48 h-48 sm:w-56 sm:h-56 relative">
                        <span className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#E2E8F0] rounded-tl-lg" />
                        <span className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#E2E8F0] rounded-tr-lg" />
                        <span className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#E2E8F0] rounded-bl-lg" />
                        <span className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#E2E8F0] rounded-br-lg" />
                      </div>
                    </div>

                    {!cameraActive && (
                      <div className="absolute inset-0 bg-[#08172E]/85 flex flex-col items-center justify-center gap-3 p-6 text-center">
                        <Camera className="w-9 h-9 text-[#CBD5E1]" />
                        <p className="text-sm font-semibold text-white">
                          {cameraSupported
                            ? 'Uruchamianie kamery lub oczekiwanie na zgodę...'
                            : 'Kamera nie jest dostępna w tej przeglądarce'}
                        </p>
                        {cameraSupported && (
                          <button
                            type="button"
                            onClick={startCameraScanner}
                            className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                          >
                            Ponów uruchomienie kamery
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[#5E6C82]">
                    Skieruj obiektyw na kod QR wyświetlony na tarczy smartwatcha lub opaski smartband. Odczyt nastąpi automatycznie.
                  </p>
                </div>
              )}

              {qrInputMode === 'image' && (
                <label className="flex flex-col items-center justify-center gap-3 p-8 rounded-2xl border-2 border-dashed border-[#B8C4D4] bg-[#F2F4F8] hover:bg-[#E9EEF5]/60 transition-colors cursor-pointer text-center">
                  <div className="w-12 h-12 rounded-xl bg-white border border-[#C9D1DC] flex items-center justify-center text-[#0F2E5C]">
                    <ImageUp className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0B162C]">
                      Zrób zdjęcie lub wybierz obraz z kodem QR
                    </p>
                    <p className="text-xs text-[#5E6C82] mt-1">
                      Obsługiwane formaty: PNG, JPG, WEBP. Kod zostanie zdekodowany lokalnie w przeglądarce.
                    </p>
                  </div>
                  <span className="px-4 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold">
                    Wybierz plik / aparat
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      void handleDecodeQrFromFile(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
              )}

              {qrInputMode === 'manual' && (
                <form onSubmit={handleManualQrDecode} className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-xs font-medium text-[#26344B]">
                      Treść kodu QR, link parowania producenta, JSON lub adres Bluetooth MAC
                    </span>
                    <textarea
                      rows={3}
                      value={manualQrText}
                      onChange={(e) => setManualQrText(e.target.value)}
                      placeholder="np. https://mi.com/band?model=Xiaomi+Smart+Band+9&mac=AA:BB:CC:11:22:33 lub AA:BB:CC:11:22:33"
                      className={`${inputLgCls} font-mono text-xs`}
                    />
                  </label>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer"
                    >
                      Rozpoznaj urządzenie z kodu
                    </button>
                  </div>
                </form>
              )}
            </>
          ) : (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#BBF7D0] bg-[#EAF7EE] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                  <div className="text-xs">
                    <p className="font-bold text-[#14532D]">Rozpoznano kod QR urządzenia</p>
                    <p className="text-[#166534] font-mono break-all">
                      {decodedQr.macAddress
                        ? `MAC: ${decodedQr.macAddress}`
                        : `Treść: ${decodedQr.raw.slice(0, 72)}${decodedQr.raw.length > 72 ? '…' : ''}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDecodedQr(null)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#BBF7D0] text-xs font-semibold text-[#15803D] hover:bg-[#F2F4F8] cursor-pointer"
                >
                  Skanuj inny kod
                </button>
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Nazwa urządzenia</span>
                  <input
                    type="text"
                    maxLength={100}
                    value={qrEditName}
                    onChange={(e) => setQrEditName(e.target.value)}
                    className={inputLgCls}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Producent</span>
                  <select
                    value={qrEditVendor}
                    onChange={(e) => setQrEditVendor(e.target.value as WearableVendor)}
                    className={inputLgCls}
                  >
                    {WEARABLE_ADAPTERS.map((a) => (
                      <option key={a.vendor} value={a.vendor}>
                        {a.vendor}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#435166]">Kategoria</span>
                  <select
                    value={qrEditCategory}
                    onChange={(e) => setQrEditCategory(e.target.value as WearableCategory)}
                    className={inputLgCls}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-[#26344B]">Uprawnienia dostępu do danych:</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_WEARABLE_PERMISSIONS.map((perm) => {
                    const checked = qrPermissions.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-xs text-[#0B162C] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setQrPermissions((prev) =>
                              e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                            )
                          }
                          className="accent-[#0F2E5C]"
                        />
                        <span className="truncate">{perm}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-[#D8DFE8]">
                <button
                  type="button"
                  disabled={savingQrDevice}
                  onClick={handleSaveQrOnly}
                  className="px-4 py-2.5 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#0B162C] hover:border-[#0F2E5C] cursor-pointer disabled:opacity-50"
                >
                  {savingQrDevice ? 'Zapisywanie...' : 'Zapisz urządzenie z QR'}
                </button>
                <button
                  type="button"
                  disabled={connectingBleMode !== null}
                  onClick={() =>
                    handleConnectBluetooth('all', qrTargetDevice || undefined, {
                      parsed: decodedQr,
                      customName: qrEditName,
                      vendor: qrEditVendor,
                      category: qrEditCategory,
                      perms: qrPermissions,
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer disabled:opacity-50"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>
                    {connectingBleMode !== null ? 'Parowanie Bluetooth...' : 'Sparuj teraz przez Bluetooth BLE'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Manual Add Device Wizard */}
      {showAddForm && (
        <form
          onSubmit={handleAddConfiguredDevice}
          className="bg-white border border-[#B8C4D4] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#0B162C]">Ręczne dodanie zegarka / smartbanda</h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="p-1.5 rounded-lg text-[#5E6C82] hover:text-[#0B162C] cursor-pointer"
              aria-label="Zamknij formularz"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Producent</span>
              <select
                value={newVendor}
                onChange={(e) => setNewVendor(e.target.value as WearableVendor)}
                className={inputLgCls}
              >
                {WEARABLE_ADAPTERS.map((a) => (
                  <option key={a.vendor} value={a.vendor}>
                    {a.vendor} (QR / Bluetooth BLE)
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Kategoria urządzenia</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as WearableCategory)}
                className={inputLgCls}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[#435166]">Nazwa urządzenia</span>
              <input
                type="text"
                required
                maxLength={100}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="np. Xiaomi Smart Band 9"
                className={inputLgCls}
              />
            </label>
          </div>

          <div className="p-4 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] text-xs text-[#091D3A] space-y-1">
            <p className="font-semibold">Instrukcja parowania QR / Bluetooth BLE:</p>
            <p>{getVendorAdapter(newVendor).requiredSetupNote}</p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#26344B]">
              Uprawnienia dostępu do danych (możesz zmienić w każdej chwili):
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {ALL_WEARABLE_PERMISSIONS.map((perm) => {
                const checked = selectedPermissions.includes(perm);
                return (
                  <label
                    key={perm}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-xs text-[#0B162C] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setSelectedPermissions((prev) =>
                          e.target.checked ? [...prev, perm] : prev.filter((p) => p !== perm)
                        )
                      }
                      className="accent-[#0F2E5C]"
                    />
                    <span className="truncate">{perm}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-xl border border-[#C9D1DC] text-xs font-semibold text-[#435166] hover:text-[#0B162C] cursor-pointer"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
            >
              Zapisz urządzenie na koncie
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: DEVICES LIST & QR / BLUETOOTH PAIRING */}
      {activeTab === 'devices' && (
        <div className="space-y-6">
          {/* Quick Dual-Mode Connection Strip (QR + Bluetooth BLE) */}
          <div className="grid md:grid-cols-2 gap-5">
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C]">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      cameraSupported
                        ? 'bg-[#EAF7EE] border-[#BBF7D0] text-[#15803D]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                    }`}
                  >
                    {cameraSupported ? 'Kamera QR gotowa' : 'Tryb zdjęcia / kodu'}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#0B162C]">Połączenie przez Skaner QR</h2>
                <p className="text-xs text-[#5E6C82] leading-relaxed">
                  Zeskanuj kod QR z ekranu smartwatcha lub opaski smartband (Xiaomi, Huawei, Garmin, Samsung, Apple, Fitbit, Wear OS). Obsługa kamery na żywo, zdjęcia QR oraz ręcznego kodu MAC.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => openQrScanner()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] transition-colors cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>Otwórz skaner QR</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    openQrScanner();
                    setQrInputMode('image');
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-[#26344B] text-xs font-semibold hover:border-[#0F2E5C] hover:text-[#091D3A] transition-colors cursor-pointer"
                >
                  <ImageUp className="w-4 h-4 text-[#0F2E5C]" />
                  <span>Wgraj zdjęcie QR</span>
                </button>
              </div>
            </div>

            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 shadow-[0_2px_10px_rgba(11,22,44,0.04)] flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C]">
                    <Bluetooth className="w-5 h-5" />
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                      bleSupported
                        ? 'bg-[#EAF7EE] border-[#BBF7D0] text-[#15803D]'
                        : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                    }`}
                  >
                    {bleSupported ? 'Web Bluetooth dostępne' : 'Wymaga Chrome / Edge'}
                  </span>
                </div>
                <h2 className="font-display text-lg font-bold text-[#0B162C]">Połączenie przez Bluetooth (BLE)</h2>
                <p className="text-xs text-[#5E6C82] leading-relaxed">
                  Bezpośrednie parowanie z zegarkiem, opaską smartband lub pasem HRM bez zewnętrznych kluczy chmurowych. Odczyt tętna na żywo (0x180D) i poziomu baterii (0x180F), jeśli urządzenie je udostępnia.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={connectingBleMode !== null}
                  onClick={() => handleConnectBluetooth('all')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Bluetooth className="w-4 h-4" />
                  <span>
                    {connectingBleMode === 'all' ? 'Szukanie BLE...' : 'Smartwatch / Smartband (BLE)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={connectingBleMode !== null}
                  onClick={() => handleConnectBluetooth('heart_rate')}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-[#26344B] text-xs font-semibold hover:border-[#0F2E5C] hover:text-[#091D3A] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <HeartPulse className="w-4 h-4 text-[#0F2E5C]" />
                  <span>
                    {connectingBleMode === 'heart_rate' ? 'Parowanie...' : 'Czujnik tętna 0x180D'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Saved Devices List */}
          {devices.length > 0 ? (
            <div className="grid md:grid-cols-2 gap-5">
              {devices.map((dev) => {
                const hasQr = dev.permissions.includes(QR_PERMISSION_TAG);
                const visiblePerms = dev.permissions.filter(
                  (p) => p !== QR_PERMISSION_TAG && p !== BLE_PERMISSION_TAG
                );
                return (
                  <div
                    key={dev.id}
                    className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C] shrink-0">
                          <Watch className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display text-lg font-bold text-[#0B162C] truncate">{dev.name}</h3>
                          <p className="text-xs text-[#5E6C82]">
                            {dev.vendor} · {dev.category} · {hasQr ? 'QR + Bluetooth BLE' : 'Bluetooth BLE'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 border ${
                          dev.status === 'connected'
                            ? 'bg-[#EAF7EE] text-[#15803D] border-[#BBF7D0]'
                            : dev.status === 'sync_error'
                              ? 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                              : 'bg-[#F2F4F8] text-[#435166] border-[#C9D1DC]'
                        }`}
                      >
                        {dev.status === 'connected'
                          ? 'Połączono'
                          : dev.status === 'sync_error'
                            ? 'Błąd połączenia'
                            : 'Gotowe do BLE'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs bg-[#F2F4F8] border border-[#D8DFE8] rounded-xl p-3.5">
                      <div className="flex items-center gap-2 text-[#435166]">
                        <Battery className="w-4 h-4 text-[#0F2E5C] shrink-0" />
                        <span>
                          Bateria:{' '}
                          <strong className="font-mono text-[#0B162C]">
                            {dev.batteryLevel !== undefined ? `${dev.batteryLevel}%` : 'Brak odczytu'}
                          </strong>
                        </span>
                      </div>
                      <div className="text-[#435166]">
                        Ostatnia synch.:{' '}
                        <strong className="text-[#0B162C]">
                          {dev.lastSyncAt ? new Date(dev.lastSyncAt).toLocaleString('pl-PL') : 'Brak'}
                        </strong>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <p className="text-[11px] text-[#5E6C82] font-medium">
                        Metoda i uprawnienia ({visiblePerms.length}):
                      </p>
                      <p className="text-xs text-[#26344B]">
                        {hasQr ? 'Sparowano przez QR · ' : ''}
                        {visiblePerms.length > 0 ? visiblePerms.join(' · ') : 'Podstawowy profil Bluetooth BLE'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#D8DFE8]">
                      <button
                        type="button"
                        disabled={connectingBleMode !== null}
                        onClick={() =>
                          handleConnectBluetooth(dev.category === 'Czujnik tętna' ? 'heart_rate' : 'all', dev)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F2E5C] text-white text-xs font-semibold hover:bg-[#0A2144] cursor-pointer disabled:opacity-50"
                      >
                        <Bluetooth className="w-3.5 h-3.5" />
                        <span>{dev.status === 'connected' ? 'Połącz ponownie' : 'Połącz Bluetooth'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openQrScanner(dev)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C9D1DC] bg-[#F2F4F8] text-xs font-semibold text-[#26344B] hover:border-[#0F2E5C] hover:text-[#091D3A] cursor-pointer"
                      >
                        <QrCode className="w-3.5 h-3.5 text-[#0F2E5C]" />
                        <span>Skanuj QR</span>
                      </button>
                      {dev.status === 'connected' && (
                        <button
                          type="button"
                          onClick={() => handleDisconnectDevice(dev)}
                          className="px-3 py-2 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#435166] hover:bg-[#F2F4F8] cursor-pointer"
                        >
                          Rozłącz
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteUserDoc(profile.uid, 'devices', dev.id)}
                        className="p-2 rounded-xl text-[#8B97AA] hover:text-[#DC2626] hover:bg-[#FEF2F2] ml-auto cursor-pointer transition-colors"
                        aria-label="Usuń urządzenie"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-10 text-center space-y-3 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <div className="w-12 h-12 rounded-2xl bg-[#E9EEF5] border border-[#B8C4D4] flex items-center justify-center text-[#0F2E5C] mx-auto">
                <Watch className="w-6 h-6" />
              </div>
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Brak sparowanych urządzeń wearable</h2>
              <p className="text-sm text-[#5E6C82] max-w-lg mx-auto">
                Zeskanuj kod QR z ekranu smartwatcha / smartbanda albo kliknij „Połącz przez Bluetooth”, aby wykryć urządzenia w pobliżu.
              </p>
            </div>
          )}

          {/* Supported Brands — QR & Bluetooth Matrix */}
          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Obsługiwane smartwatche i smartbandy (QR + Bluetooth BLE)
              </h2>
              <span className="text-xs text-[#5E6C82]">
                Web Bluetooth:{' '}
                <strong className={bleSupported ? 'text-[#15803D]' : 'text-[#DC2626]'}>
                  {bleSupported ? 'Dostępne' : 'Niedostępne'}
                </strong>{' '}
                · Kamera QR:{' '}
                <strong className={cameraSupported ? 'text-[#15803D]' : 'text-[#B45309]'}>
                  {cameraSupported ? 'Dostępna' : 'Plik / kod ręczny'}
                </strong>
              </span>
            </div>
            <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
              {WEARABLE_ADAPTERS.map((a) => (
                <div key={a.vendor} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#0B162C]">
                      {a.vendor}{' '}
                      <span className="font-normal text-[#5E6C82]">({a.exampleModels.slice(0, 2).join(', ')})</span>
                    </p>
                    <p className="text-[#5E6C82] mt-0.5">{a.requiredSetupNote}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg font-semibold shrink-0 w-fit bg-[#EAF7EE] text-[#15803D] border border-[#BBF7D0]">
                    Skaner QR + Bluetooth
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: SPORT TELEMETRY & REAL DATA IMPORT */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6">
          {/* Mandatory Non-Diagnostic Medical Disclaimer */}
          <div className="bg-[#E9EEF5] border border-[#B8C4D4] rounded-2xl p-4 flex items-start gap-3 text-xs text-[#091D3A]">
            <AlertTriangle className="w-5 h-5 text-[#0F2E5C] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#0B162C]">
                Charakter informacyjny danych sportowych (brak diagnoz medycznych)
              </p>
              <p className="text-[#26344B] mt-0.5">
                Parametry tętna, HRV, snu i regeneracji mają wyłącznie charakter sportowy. Platforma MK AI SPORT nie stawia diagnoz lekarskich ani nie zastępuje konsultacji medycznej. Brakujące sensory urządzeń są oznaczone jawnie jako niedostępne.
              </p>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <p className="text-xs text-[#5E6C82] flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-[#0F2E5C]" />
                Tętno bieżące / ostatnie
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-2">
                {liveBpm !== null
                  ? `${liveBpm} BPM`
                  : latestSample?.heartRateBpm
                    ? `${latestSample.heartRateBpm} BPM`
                    : 'Brak odczytu'}
              </p>
              <p className="text-[11px] text-[#5E6C82] mt-1">
                Spoczynkowe:{' '}
                {activeDeviceForTelemetry?.capabilities?.supportsRestingHr === false
                  ? 'Niedostępne dla czujnika'
                  : latestSample?.restingHrBpm
                    ? `${latestSample.restingHrBpm} BPM`
                    : 'Brak danych'}
              </p>
            </div>

            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <p className="text-xs text-[#5E6C82] flex items-center gap-1.5">
                <Footprints className="w-4 h-4 text-[#0F2E5C]" />
                Kroki i dystans
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-2">
                {activeDeviceForTelemetry?.capabilities?.supportsSteps === false
                  ? 'Niedostępne'
                  : latestSample?.steps !== undefined
                    ? latestSample.steps.toLocaleString('pl-PL')
                    : 'Brak odczytu'}
              </p>
              <p className="text-[11px] text-[#5E6C82] mt-1">
                Dystans:{' '}
                {latestSample?.distanceKm !== undefined ? `${latestSample.distanceKm} km` : 'Brak danych'}
              </p>
            </div>

            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <p className="text-xs text-[#5E6C82] flex items-center gap-1.5">
                <Moon className="w-4 h-4 text-[#0F2E5C]" />
                Sen i regeneracja
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0B162C] mt-2">
                {activeDeviceForTelemetry?.capabilities?.supportsSleep === false
                  ? 'Niedostępne'
                  : latestSample?.sleepMinutes !== undefined
                    ? `${(latestSample.sleepMinutes / 60).toFixed(1)} h`
                    : 'Brak odczytu'}
              </p>
              <p className="text-[11px] text-[#5E6C82] mt-1">
                HRV: {latestSample?.hrvMs !== undefined ? `${latestSample.hrvMs} ms` : 'Brak danych'} · Gotowość:{' '}
                {latestSample?.recoveryScore !== undefined ? `${latestSample.recoveryScore}%` : '—'}
              </p>
            </div>

            <div className="bg-white border border-[#C9D1DC] rounded-2xl p-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
              <p className="text-xs text-[#5E6C82] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#0F2E5C]" />
                Kalorie i czas aktywności
              </p>
              <p className="text-2xl font-bold font-mono tabular-nums text-[#0F2E5C] mt-2">
                {latestSample?.caloriesBurned !== undefined ? `${latestSample.caloriesBurned} kcal` : 'Brak odczytu'}
              </p>
              <p className="text-[11px] text-[#5E6C82] mt-1">
                Aktywność: {latestSample?.activeMinutes !== undefined ? `${latestSample.activeMinutes} min` : 'Brak danych'}
              </p>
            </div>
          </div>

          {/* Chart of recorded samples */}
          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">Historia pomiarów ({samples.length})</h2>
              <span className="text-xs text-[#5E6C82]">Automatycznie przekazywane do AI Trenera</span>
            </div>

            {samples.length > 0 ? (
              <div className="space-y-4">
                <div className="grid grid-cols-7 sm:grid-cols-10 gap-2 items-end h-36 pt-4">
                  {samples
                    .slice(0, 10)
                    .reverse()
                    .map((s) => {
                      const val = s.heartRateBpm || (s.steps ? Math.min(200, Math.round(s.steps / 100)) : 50);
                      const pct = Math.min(100, Math.max(15, Math.round((val / 200) * 100)));
                      return (
                        <div key={s.id} className="flex flex-col items-center gap-1.5 h-full justify-end">
                          <span className="text-[10px] font-mono tabular-nums text-[#091D3A] font-semibold">
                            {s.heartRateBpm ? `${s.heartRateBpm}` : s.steps ? `${Math.round(s.steps / 1000)}k` : '—'}
                          </span>
                          <div className="w-full max-w-[26px] h-24 bg-[#E6EAF0] rounded-lg relative overflow-hidden border border-[#C9D1DC]">
                            <div
                              className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#091D3A] to-[#2A528A]"
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-[#5E6C82]">
                            {new Date(s.recordedAt).toLocaleDateString('pl-PL', { day: '2-digit', month: '2-digit' })}
                          </span>
                        </div>
                      );
                    })}
                </div>

                <div className="divide-y divide-[#D8DFE8] border-t border-[#D8DFE8]">
                  {samples.slice(0, 6).map((s) => (
                    <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="text-[#0B162C] font-semibold">{s.deviceName}</p>
                        <p className="text-[#5E6C82]">
                          {new Date(s.recordedAt).toLocaleString('pl-PL')} · Źródło:{' '}
                          {s.sourceType === 'ble_live'
                            ? 'Bluetooth BLE'
                            : s.sourceType === 'cloud_api'
                              ? 'API'
                              : 'Import użytkownika'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-3 font-mono tabular-nums text-[#26344B]">
                        {s.heartRateBpm !== undefined && <span>HR {s.heartRateBpm} BPM</span>}
                        {s.steps !== undefined && <span>{s.steps} kroków</span>}
                        {s.caloriesBurned !== undefined && <span>{s.caloriesBurned} kcal</span>}
                        {s.sleepMinutes !== undefined && <span>Sen {s.sleepMinutes}m</span>}
                        {s.hrvMs !== undefined && <span>HRV {s.hrvMs}ms</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#5E6C82] py-4">
                Brak zapisanych pomiarów. Połącz smartwatch / czujnik przez Bluetooth BLE albo zaimportuj rzeczywiste dane z zegarka poniżej.
              </p>
            )}
          </div>

          {/* Import Real Device Telemetry */}
          <form
            onSubmit={handleImportSample}
            className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0B162C]">
                  Import odczytów z urządzenia / eksportu CSV lub JSON
                </h2>
                <p className="text-xs text-[#5E6C82]">
                  Możesz dodatkowo wgrać plik eksportu ze smartwatcha lub wpisać rzeczywiste wartości odczytane z opaski.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#B8C4D4] bg-[#E9EEF5] text-xs font-semibold text-[#091D3A] hover:bg-[#DAE2EE] cursor-pointer transition-colors">
                <FileUp className="w-4 h-4 text-[#0F2E5C]" />
                <span>Wgraj plik CSV / JSON</span>
                <input
                  type="file"
                  accept=".csv,.json,application/json,text/csv"
                  className="hidden"
                  onChange={(e) => handleJsonCsvImport(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <label className="block space-y-1 sm:col-span-2 lg:col-span-1">
                <span className="text-[11px] font-medium text-[#435166]">Urządzenie</span>
                <select
                  value={importDeviceId}
                  onChange={(e) => setImportDeviceId(e.target.value)}
                  className={inputCls}
                >
                  {devices.length === 0 && <option value="">Brak urządzeń</option>}
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Tętno (BPM)</span>
                <input
                  type="number"
                  min={25}
                  max={250}
                  value={impHr}
                  onChange={(e) => setImpHr(e.target.value)}
                  placeholder="np. 142"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Spoczynkowe (BPM)</span>
                <input
                  type="number"
                  min={25}
                  max={160}
                  value={impRestingHr}
                  onChange={(e) => setImpRestingHr(e.target.value)}
                  placeholder="np. 54"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Kroki</span>
                <input
                  type="number"
                  min={0}
                  max={200000}
                  value={impSteps}
                  onChange={(e) => setImpSteps(e.target.value)}
                  placeholder="np. 9850"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Dystans (km)</span>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={500}
                  value={impDistance}
                  onChange={(e) => setImpDistance(e.target.value)}
                  placeholder="np. 7.4"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Kalorie (kcal)</span>
                <input
                  type="number"
                  min={0}
                  max={15000}
                  value={impCalories}
                  onChange={(e) => setImpCalories(e.target.value)}
                  placeholder="np. 540"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Czas aktywn. (min)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={impActiveMin}
                  onChange={(e) => setImpActiveMin(e.target.value)}
                  placeholder="np. 52"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Sen (min)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={impSleepMin}
                  onChange={(e) => setImpSleepMin(e.target.value)}
                  placeholder="np. 450"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">HRV (ms)</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={impHrv}
                  onChange={(e) => setImpHrv(e.target.value)}
                  placeholder="np. 62"
                  className={`${inputCls} font-mono`}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#435166]">Regeneracja (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={impRecovery}
                  onChange={(e) => setImpRecovery(e.target.value)}
                  placeholder="np. 82"
                  className={`${inputCls} font-mono`}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={savingImport || devices.length === 0}
              className="px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] disabled:opacity-50 cursor-pointer"
            >
              {savingImport ? 'Zapisywanie pomiaru...' : 'Zapisz odczyt z urządzenia'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: SYNC SETTINGS, HISTORY & WATCH NOTIFICATIONS */}
      {activeTab === 'sync_alerts' && (
        <div className="grid lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-5 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <div className="flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#0F2E5C]" />
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Synchronizacja i powiadomienia na zegarek
              </h2>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[#26344B]">
                Częstotliwość synchronizacji (minuty, 0 = tylko ręcznie)
              </span>
              <select
                value={syncIntervalMin}
                onChange={(e) => setSyncIntervalMin(Number(e.target.value))}
                className={inputLgCls}
              >
                <option value={0}>Ręcznie / na żywo BLE</option>
                <option value={5}>Co 5 minut</option>
                <option value={15}>Co 15 minut</option>
                <option value={30}>Co 30 minut</option>
                <option value={60}>Co 60 minut</option>
              </select>
            </label>

            <div className="space-y-1 border-t border-[#D8DFE8] pt-3">
              {[
                { key: 'workoutReminders', label: 'Przypomnienia o treningu na smartwatch' },
                { key: 'hydrationReminders', label: 'Przypomnienia o nawodnieniu MICROKROPELKA' },
                { key: 'workoutCompletion', label: 'Podsumowania po zakończeniu treningu' },
                { key: 'activityAlerts', label: 'Alerty braku aktywności i stref tętna' },
                { key: 'sosAlerts', label: 'Powiadomienia alarmowe SOS na zegarku' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between py-2 text-xs text-[#26344B] cursor-pointer"
                >
                  <span>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={watchNotif[item.key as keyof WatchNotificationSettings]}
                    onChange={(e) => setWatchNotif((prev) => ({ ...prev, [item.key]: e.target.checked }))}
                    className="accent-[#0F2E5C] w-4 h-4"
                  />
                </label>
              ))}
            </div>

            <div className="p-3.5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#26344B]">
                Uprawnienia powiadomień przeglądarki:{' '}
                <strong className="text-[#091D3A]">
                  {browserNotifPermission === 'granted'
                    ? 'Przyznane'
                    : browserNotifPermission === 'denied'
                      ? 'Zablokowane'
                      : browserNotifPermission === 'unsupported'
                        ? 'Nieobsługiwane'
                        : 'Wymaga zgody'}
                </strong>
              </span>
              {browserNotifPermission !== 'granted' && browserNotifPermission !== 'unsupported' && (
                <button
                  type="button"
                  onClick={handleRequestNotificationPermission}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#C9D1DC] text-[#0B162C] font-semibold hover:border-[#0F2E5C] cursor-pointer"
                >
                  Poproś o zgodę
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={handleSaveSyncAndWatchNotif}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0F2E5C] text-white font-semibold text-xs hover:bg-[#0A2144] cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{savingSettings ? 'Zapisywanie...' : 'Zapisz ustawienia'}</span>
            </button>
          </div>

          <div className="lg:col-span-6 bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#0B162C]">
                Historia parowania i synchronizacji ({syncLogs.length})
              </h2>
            </div>

            {syncLogs.length > 0 ? (
              <div className="divide-y divide-[#D8DFE8] max-h-96 overflow-y-auto">
                {syncLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="py-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B162C]">{log.deviceName}</span>
                      <span
                        className={`font-semibold ${
                          log.status === 'success'
                            ? 'text-[#15803D]'
                            : log.status === 'connection_lost'
                              ? 'text-[#B45309]'
                              : 'text-[#DC2626]'
                        }`}
                      >
                        {log.status === 'success'
                          ? 'OK'
                          : log.status === 'connection_lost'
                            ? 'Rozłączono'
                            : log.status === 'setup_required'
                              ? 'Wymaga konfiguracji'
                              : 'Błąd'}
                      </span>
                    </div>
                    <p className="text-[#435166]">{log.message}</p>
                    <p className="text-[11px] text-[#8B97AA]">{new Date(log.syncedAt).toLocaleString('pl-PL')}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center space-y-2 text-xs text-[#5E6C82]">
                <WifiOff className="w-6 h-6 mx-auto text-[#8B97AA]" />
                <p>Brak zarejestrowanych prób parowania lub synchronizacji.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: WATCH SOS */}
      {activeTab === 'watch_sos' && (
        <div className="space-y-6">
          <div className="bg-[#FEF2F2] border border-[#FECACA] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#991B1B] font-bold text-sm">
                <ShieldAlert className="w-5 h-5 text-[#DC2626] shrink-0" />
                <span>SOS na smartwatchu NIE zastępuje numeru alarmowego 112</span>
              </div>
              <p className="text-xs text-[#7F1D1D] leading-relaxed max-w-2xl">
                W przypadku poważnego urazu, utraty przytomności lub zagrożenia życia natychmiast zadzwoń pod numer alarmowy 112.
              </p>
            </div>
            <a
              href="tel:112"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#DC2626] text-white font-bold text-sm hover:bg-[#B91C1C] whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>Zadzwoń 112</span>
            </a>
          </div>

          <div className="bg-white border border-[#C9D1DC] rounded-2xl p-6 space-y-4 shadow-[0_2px_10px_rgba(11,22,44,0.04)]">
            <h2 className="font-display text-lg font-bold text-[#0B162C]">
              Kompatybilne zegarki z funkcją Watch SOS
            </h2>
            {sosCompatibleDevices.length > 0 ? (
              <div className="space-y-4">
                <label className="block space-y-1.5 max-w-md">
                  <span className="text-xs font-medium text-[#435166]">Wybierz zegarek wyzwalający</span>
                  <select
                    value={watchSosDeviceId}
                    onChange={(e) => setWatchSosDeviceId(e.target.value)}
                    className={inputLgCls}
                  >
                    {sosCompatibleDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.vendor})
                      </option>
                    ))}
                  </select>
                </label>

                <div className="p-4 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-xs text-[#26344B] space-y-1">
                  <p>
                    Udostępnianie lokalizacji przy alercie:{' '}
                    <strong className="text-[#0B162C]">
                      {profile.privacySettings?.shareSosLocation ? 'Włączone (obszar z profilu)' : 'Wyłączone'}
                    </strong>
                  </p>
                  <p>
                    Aktywni ochotnicy SOS w społeczności:{' '}
                    <strong className="text-[#0B162C]">
                      {optInResponders.filter((r) => r.userId !== profile.uid).length}
                    </strong>
                  </p>
                </div>

                {!watchSosConfirmOpen ? (
                  <button
                    type="button"
                    onClick={() => setWatchSosConfirmOpen(true)}
                    className="px-5 py-3 rounded-xl bg-[#DC2626] text-white font-bold text-xs hover:bg-[#B91C1C] cursor-pointer"
                  >
                    Uruchom test / wyślij SOS z poziomu zegarka
                  </button>
                ) : (
                  <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] space-y-3">
                    <p className="text-xs font-semibold text-[#991B1B]">
                      Potwierdź wysłanie alertu SOS do ochotników MK AI SPORT (możesz go anulować w sekcji SOS):
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        disabled={watchSosSending}
                        onClick={handleTriggerWatchSos}
                        className="px-4 py-2 rounded-xl bg-[#DC2626] text-white text-xs font-bold hover:bg-[#B91C1C] cursor-pointer"
                      >
                        {watchSosSending ? 'Wysyłanie...' : 'Potwierdzam wysłanie SOS'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setWatchSosConfirmOpen(false)}
                        className="px-4 py-2 rounded-xl border border-[#C9D1DC] bg-white text-xs font-semibold text-[#26344B] cursor-pointer"
                      >
                        Anuluj wywołanie
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-5 rounded-xl bg-[#F2F4F8] border border-[#C9D1DC] text-xs text-[#435166] space-y-2">
                <p className="text-[#0B162C] font-semibold">Brak kompatybilnego zegarka z funkcją Watch SOS</p>
                <p>
                  Proste opaski fitness, czujniki tętna BLE oraz wybrane smartbandy nie obsługują wyzwalacza SOS z nadgarstka. Sparuj kompatybilny smartwatch (np. Apple Watch, Garmin, Wear OS, Samsung lub Huawei) z zaznaczonym uprawnieniem „Wyzwalacz SOS z zegarka”, albo skorzystaj z pełnego modułu SOS Sportu w aplikacji.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
