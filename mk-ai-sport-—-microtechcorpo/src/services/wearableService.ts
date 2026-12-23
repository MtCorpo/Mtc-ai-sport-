import type {
  WearableCapabilities,
  WearableCategory,
  WearableProtocol,
  WearableSample,
  WearableVendor,
} from '../types';

export interface VendorAdapterInfo {
  vendor: WearableVendor;
  defaultCategory: WearableCategory;
  protocol: WearableProtocol;
  exampleModels: string[];
  supportsLiveBrowserBle: boolean;
  supportsQrPairing: boolean;
  requiredSetupNote: string;
  capabilities: WearableCapabilities;
}

export const WEARABLE_ADAPTERS: VendorAdapterInfo[] = [
  {
    vendor: 'BLE Standard',
    defaultCategory: 'Czujnik tętna',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Pas piersiowy HRM BLE', 'Opaska tętna BLE 0x180D', 'Czujnik Garmin/Polar/Wahoo BLE'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Bezpośrednie parowanie przez Skaner QR (etykieta urządzenia/instrukcja) oraz Bluetooth BLE (GATT Heart Rate 0x180D i Battery 0x180F). Wymaga Chrome lub Edge oraz włączonego Bluetooth.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: false,
      supportsSteps: false,
      supportsDistance: false,
      supportsCalories: false,
      supportsSleep: false,
      supportsHrv: false,
      supportsRecovery: false,
      supportsWatchSos: false,
    },
  },
  {
    vendor: 'Xiaomi',
    defaultCategory: 'Smartband',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Xiaomi Smart Band 9', 'Xiaomi Smart Band 8', 'Xiaomi Watch S3', 'Redmi Watch 4'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zeskanuj kod QR wyświetlony na ekranie opaski/zegarka podczas parowania, a następnie połącz przez Bluetooth BLE. Włącz udostępnianie tętna BLE w ustawieniach opaski, aby odbierać BPM na żywo.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: false,
      supportsRecovery: false,
      supportsWatchSos: false,
    },
  },
  {
    vendor: 'Huawei',
    defaultCategory: 'Smartwatch',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Huawei Watch GT 5', 'Huawei Band 9', 'Huawei Watch Fit 3'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zeskanuj kod QR z ekranu zegarka lub opaski Huawei i sparuj urządzenie przez Bluetooth BLE. Pełną historię snu i kroków możesz dodatkowo wgrać z pliku CSV/JSON.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: false,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
  {
    vendor: 'Garmin',
    defaultCategory: 'Zegarek sportowy',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Garmin Forerunner 965', 'Garmin Fenix 8', 'Garmin Venu 3'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zeskanuj kod QR parowania z zegarka Garmin i połącz przez Bluetooth BLE. Aby odbierać tętno na żywo, włącz w zegarku funkcję „Transmituj tętno” (profil BLE 0x180D).',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: true,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
  {
    vendor: 'Samsung',
    defaultCategory: 'Smartwatch',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Samsung Galaxy Watch 7', 'Galaxy Watch Ultra', 'Galaxy Fit 3'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Sparuj zegarek lub opaskę Galaxy Fit przez Skaner QR oraz Bluetooth BLE (tryb wykrywania urządzeń BLE). Rozszerzone statystyki możesz dodatkowo importować w zakładce Dane sportowe.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: false,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
  {
    vendor: 'Apple',
    defaultCategory: 'Smartwatch',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Apple Watch Ultra 2', 'Apple Watch Series 10', 'Apple Watch SE'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zarejestruj zegarek przez kod QR lub połącz przez Bluetooth BLE (przy aktywnym nadajniku BLE 0x180D). Na iOS przeglądarka Safari ogranicza Web Bluetooth — w takim przypadku skorzystaj z Chrome/Edge lub importu CSV/JSON.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: true,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
  {
    vendor: 'Google Wear OS',
    defaultCategory: 'Smartwatch',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Pixel Watch 3', 'TicWatch Pro 5', 'OnePlus Watch 2'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zeskanuj kod QR z ekranu konfiguracji Wear OS i nawiąż połączenie Bluetooth BLE. Dla tętna na żywo włącz w zegarku nadawanie BLE Heart Rate (0x180D).',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: true,
      supportsRecovery: true,
      supportsWatchSos: true,
    },
  },
  {
    vendor: 'Fitbit',
    defaultCategory: 'Opaska fitness',
    protocol: 'Web Bluetooth BLE',
    exampleModels: ['Fitbit Charge 6', 'Fitbit Sense 2', 'Fitbit Versa 4'],
    supportsLiveBrowserBle: true,
    supportsQrPairing: true,
    requiredSetupNote:
      'Zeskanuj kod QR z opaski lub opakowania Fitbit i sparuj przez Bluetooth BLE. W wybranych modelach (np. Charge 6) możesz włączyć transmisję tętna Bluetooth dla sprzętu fitness.',
    capabilities: {
      supportsHeartRate: true,
      supportsRestingHr: true,
      supportsSteps: true,
      supportsDistance: true,
      supportsCalories: true,
      supportsSleep: true,
      supportsHrv: true,
      supportsRecovery: true,
      supportsWatchSos: false,
    },
  },
];

export const ALL_WEARABLE_PERMISSIONS = [
  'Tętno (BPM)',
  'Tętno spoczynkowe',
  'Kroki i dystans',
  'Spalone kalorie',
  'Analiza snu',
  'HRV i regeneracja',
  'Powiadomienia na zegarek',
  'Wyzwalacz SOS z zegarka',
];

export interface ParsedQrWearable {
  raw: string;
  name: string;
  vendor: WearableVendor;
  category: WearableCategory;
  macAddress?: string;
  pairingToken?: string;
  supportsWatchSos: boolean;
  sourceFormat: 'json' | 'url' | 'key_value' | 'plain';
}

function detectVendorAndCategory(
  hintText: string,
  explicitType?: string
): { vendor: WearableVendor; category: WearableCategory } {
  const lower = `${hintText} ${explicitType || ''}`.toLowerCase();

  let vendor: WearableVendor = 'BLE Standard';
  if (/xiaomi|mi[\s_-]?band|smart[\s_-]?band|redmi|amazfit|zepp|mihealth|miot/.test(lower)) {
    vendor = 'Xiaomi';
  } else if (/huawei|honor|hihonor|harmony|watch[\s_-]?gt/.test(lower)) {
    vendor = 'Huawei';
  } else if (/garmin|forerunner|fenix|venu|epix|instinct/.test(lower)) {
    vendor = 'Garmin';
  } else if (/samsung|galaxy[\s_-]?watch|galaxy[\s_-]?fit|sm-[r|l]/.test(lower)) {
    vendor = 'Samsung';
  } else if (/apple|watchos|iwatch/.test(lower)) {
    vendor = 'Apple';
  } else if (/fitbit|charge[\s_-]?[456]|versa|sense|inspire/.test(lower)) {
    vendor = 'Fitbit';
  } else if (/pixel[\s_-]?watch|wear[\s_-]?os|ticwatch|oneplus[\s_-]?watch|fossil/.test(lower)) {
    vendor = 'Google Wear OS';
  }

  let category: WearableCategory = getVendorAdapter(vendor).defaultCategory;
  if (/smartband|mi[\s_-]?band|smart[\s_-]?band|band[\s_-]?[0-9]|galaxy[\s_-]?fit/.test(lower)) {
    category = 'Smartband';
  } else if (/opaska|fitness[\s_-]?band|charge|inspire|tracker/.test(lower)) {
    category = 'Opaska fitness';
  } else if (/forerunner|fenix|epix|instinct|suunto|sport/.test(lower)) {
    category = 'Zegarek sportowy';
  } else if (/hrm|polar|wahoo|chest|czujnik|sensor|0x180d/.test(lower)) {
    category = 'Czujnik tętna';
  } else if (/watch|smartwatch|zegarek/.test(lower)) {
    category = 'Smartwatch';
  }

  return { vendor, category };
}

function extractMacAddress(text: string): string | undefined {
  const match = text.match(/([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}/);
  if (match) {
    return match[0].replace(/-/g, ':').toUpperCase();
  }
  const compact = text.match(/(?:mac|bt|addr|address)[=: ]+([0-9A-Fa-f]{12})\b/i);
  if (compact) {
    return compact[1]
      .toUpperCase()
      .match(/.{1,2}/g)
      ?.join(':');
  }
  return undefined;
}

export function parseWearableQrPayload(rawInput: string): ParsedQrWearable {
  const raw = rawInput.trim();
  const macAddress = extractMacAddress(raw);

  // 1. JSON payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const rawName = String(obj.name || obj.model || obj.device || obj.deviceName || obj.d || '').trim();
      const rawVendor = String(obj.vendor || obj.brand || obj.manufacturer || '').trim();
      const rawType = String(obj.category || obj.type || '').trim();
      const token = String(obj.token || obj.pin || obj.code || obj.sn || obj.id || obj.pid || '').trim() || undefined;
      const jsonMac =
        extractMacAddress(String(obj.mac || obj.bt || obj.ble || obj.address || '')) || macAddress;

      const { vendor, category } = detectVendorAndCategory(`${rawVendor} ${rawName} ${raw}`, rawType);
      const adapter = getVendorAdapter(vendor);
      const name = (rawName || (jsonMac ? `${vendor} ${category} (${jsonMac.slice(-5)})` : adapter.exampleModels[0])).slice(
        0,
        100
      );

      return {
        raw,
        name,
        vendor,
        category,
        macAddress: jsonMac,
        pairingToken: token,
        supportsWatchSos: adapter.capabilities.supportsWatchSos,
        sourceFormat: 'json',
      };
    } catch {
      // Fallback to other parsers
    }
  }

  // 2. URL / Deep link (https://, mihealth://, huawei://, garmin://, fitbit://, etc.)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(raw)) {
    try {
      const url = new URL(raw);
      const params = url.searchParams;
      const paramName =
        params.get('name') ||
        params.get('model') ||
        params.get('device') ||
        params.get('d') ||
        params.get('dn') ||
        params.get('m') ||
        '';
      const paramVendor = params.get('vendor') || params.get('brand') || '';
      const paramType = params.get('type') || params.get('cat') || '';
      const paramMac =
        extractMacAddress(
          `${params.get('mac') || ''} ${params.get('bt') || ''} ${params.get('a') || ''} ${params.get('addr') || ''}`
        ) || macAddress;
      const token =
        params.get('sn') ||
        params.get('id') ||
        params.get('pid') ||
        params.get('code') ||
        params.get('token') ||
        params.get('did') ||
        undefined;

      const combined = `${url.protocol} ${url.hostname} ${url.pathname} ${paramVendor} ${paramName}`;
      const { vendor, category } = detectVendorAndCategory(combined, paramType);
      const adapter = getVendorAdapter(vendor);
      const fallbackSuffix = paramMac ? paramMac.slice(-5) : token ? token.slice(-6) : 'QR';
      const name = (paramName.trim() || `${vendor === 'BLE Standard' ? category : vendor} (${fallbackSuffix})`).slice(
        0,
        100
      );

      return {
        raw,
        name,
        vendor,
        category,
        macAddress: paramMac,
        pairingToken: token,
        supportsWatchSos: adapter.capabilities.supportsWatchSos,
        sourceFormat: 'url',
      };
    } catch {
      // Fallback below
    }
  }

  // 3. Key-value format (e.g. "NAME:Xiaomi Band 9;MAC:AA:BB:CC:DD:EE:FF" or "BLE=Garmin;SN=12345")
  if (/[;,\n|]/.test(raw) && /[=:]/.test(raw)) {
    const kv: Record<string, string> = {};
    raw.split(/[;,\n|]+/).forEach((part) => {
      const idx = part.search(/[=:]/);
      if (idx > 0) {
        const key = part.slice(0, idx).trim().toLowerCase();
        const val = part.slice(idx + 1).trim();
        if (key && val) kv[key] = val;
      }
    });
    const kvName = kv.name || kv.model || kv.device || kv.ble || kv.d || '';
    const kvVendor = kv.vendor || kv.brand || kv.v || '';
    const kvType = kv.type || kv.category || kv.c || '';
    const token = kv.sn || kv.id || kv.code || kv.pin || kv.token || undefined;
    const { vendor, category } = detectVendorAndCategory(`${kvVendor} ${kvName} ${raw}`, kvType);
    const adapter = getVendorAdapter(vendor);
    const name = (kvName || (macAddress ? `${vendor} ${category} (${macAddress.slice(-5)})` : adapter.exampleModels[0])).slice(
      0,
      100
    );

    return {
      raw,
      name,
      vendor,
      category,
      macAddress,
      pairingToken: token,
      supportsWatchSos: adapter.capabilities.supportsWatchSos,
      sourceFormat: 'key_value',
    };
  }

  // 4. Plain text / MAC / model identifier
  const { vendor, category } = detectVendorAndCategory(raw);
  const adapter = getVendorAdapter(vendor);
  const cleanedName = raw.replace(/\s+/g, ' ').trim();
  const isOnlyMac = macAddress && cleanedName.replace(/[:-]/g, '').length === 12;
  const name = (
    isOnlyMac
      ? `Smartwatch / Opaska BLE (${macAddress.slice(-5)})`
      : cleanedName.length >= 3 && cleanedName.length <= 60
        ? cleanedName
        : `${vendor === 'BLE Standard' ? category : vendor} (QR ${cleanedName.slice(0, 8)})`
  ).slice(0, 100);

  return {
    raw,
    name,
    vendor,
    category,
    macAddress,
    pairingToken: cleanedName.length <= 48 ? cleanedName : cleanedName.slice(0, 48),
    supportsWatchSos: adapter.capabilities.supportsWatchSos,
    sourceFormat: 'plain',
  };
}

export interface BleConnectionHandle {
  deviceName: string;
  deviceId?: string;
  batteryLevel?: number;
  hasHeartRateStream: boolean;
  disconnect: () => void;
}

interface BluetoothRemoteGATTCharacteristicLike {
  startNotifications: () => Promise<unknown>;
  readValue: () => Promise<DataView>;
  addEventListener: (event: string, listener: (ev: { target: { value: DataView } }) => void) => void;
}

interface BluetoothRemoteGATTServiceLike {
  getCharacteristic: (uuid: string) => Promise<BluetoothRemoteGATTCharacteristicLike>;
}

interface BluetoothRemoteGATTServerLike {
  connect: () => Promise<BluetoothRemoteGATTServerLike>;
  disconnect: () => void;
  getPrimaryService: (uuid: string) => Promise<BluetoothRemoteGATTServiceLike>;
}

interface BluetoothDeviceLike {
  id?: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLike;
  addEventListener: (event: string, listener: () => void) => void;
}

export function isWebBluetoothAvailable(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

export function isCameraQrAvailable(): boolean {
  return typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);
}

export function parseHeartRateMeasurement(value: DataView): number | null {
  if (value.byteLength < 2) return null;
  const flags = value.getUint8(0);
  const is16Bit = (flags & 0x01) !== 0;
  const bpm = is16Bit && value.byteLength >= 3 ? value.getUint16(1, true) : value.getUint8(1);
  if (bpm < 25 || bpm > 250) return null;
  return bpm;
}

export interface ConnectBleOptions {
  mode: 'heart_rate' | 'all';
  onHeartRate: (bpm: number) => void;
  onDisconnect: () => void;
}

export async function connectBleWearableDevice({
  mode,
  onHeartRate,
  onDisconnect,
}: ConnectBleOptions): Promise<BleConnectionHandle> {
  if (!isWebBluetoothAvailable()) {
    throw new Error(
      'Twoja przeglądarka nie obsługuje Web Bluetooth. Użyj Chrome lub Edge na komputerze albo Androidzie (połączenie HTTPS) i włącz Bluetooth.'
    );
  }

  const navWithBle = navigator as unknown as {
    bluetooth: {
      requestDevice: (opts: {
        filters?: Array<{ services?: string[]; namePrefix?: string }>;
        acceptAllDevices?: boolean;
        optionalServices?: string[];
      }) => Promise<BluetoothDeviceLike>;
    };
  };

  let bleDevice: BluetoothDeviceLike;
  try {
    bleDevice =
      mode === 'heart_rate'
        ? await navWithBle.bluetooth.requestDevice({
            filters: [{ services: ['heart_rate'] }],
            optionalServices: ['battery_service', 'device_information'],
          })
        : await navWithBle.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: ['heart_rate', 'battery_service', 'device_information'],
          });
  } catch (err) {
    if (err instanceof Error && (err.name === 'NotFoundError' || /cancelled|canceled/i.test(err.message))) {
      throw new Error('Anulowano wybór urządzenia Bluetooth lub nie wykryto aktywnego zegarka / opaski w pobliżu.');
    }
    throw err;
  }

  if (!bleDevice.gatt) {
    throw new Error('Wybrane urządzenie Bluetooth nie udostępnia profilu GATT (BLE).');
  }

  const server = await bleDevice.gatt.connect();
  bleDevice.addEventListener('gattserverdisconnected', onDisconnect);

  let batteryLevel: number | undefined;
  try {
    const batService = await server.getPrimaryService('battery_service');
    const batChar = await batService.getCharacteristic('battery_level');
    const batVal = await batChar.readValue();
    const level = batVal.getUint8(0);
    if (level >= 0 && level <= 100) {
      batteryLevel = level;
    }
  } catch {
    batteryLevel = undefined;
  }

  let hasHeartRateStream = false;
  try {
    const hrService = await server.getPrimaryService('heart_rate');
    const hrChar = await hrService.getCharacteristic('heart_rate_measurement');
    await hrChar.startNotifications();
    hrChar.addEventListener('characteristicvaluechanged', (ev) => {
      const val = ev.target?.value;
      if (!val) return;
      const bpm = parseHeartRateMeasurement(val);
      if (bpm !== null) {
        onHeartRate(bpm);
      }
    });
    hasHeartRateStream = true;
  } catch {
    if (mode === 'heart_rate') {
      try {
        bleDevice.gatt.disconnect();
      } catch {
        // Ignore
      }
      throw new Error(
        'Wybrane urządzenie nie udostępnia standardowego strumienia tętna GATT (0x180D). Włącz w zegarku opcję „Transmituj tętno” lub użyj trybu „Wszystkie smartwatche / smartbandy (BLE)”.'
      );
    }
    hasHeartRateStream = false;
  }

  return {
    deviceName: bleDevice.name || (mode === 'heart_rate' ? 'Czujnik tętna BLE' : 'Urządzenie Bluetooth BLE'),
    deviceId: bleDevice.id,
    batteryLevel,
    hasHeartRateStream,
    disconnect: () => {
      try {
        bleDevice.gatt?.disconnect();
      } catch {
        // Ignore disconnect errors
      }
    },
  };
}

export async function connectBleHeartRateSensor(
  onHeartRate: (bpm: number) => void,
  onDisconnect: () => void
): Promise<BleConnectionHandle> {
  return connectBleWearableDevice({
    mode: 'heart_rate',
    onHeartRate,
    onDisconnect,
  });
}

export function getVendorAdapter(vendor: WearableVendor): VendorAdapterInfo {
  return WEARABLE_ADAPTERS.find((a) => a.vendor === vendor) || WEARABLE_ADAPTERS[0];
}

export function buildWearableCoachSummary(samples: WearableSample[]): Record<string, unknown> | null {
  if (!samples.length) return null;
  const latest = samples[0];
  return {
    deviceName: latest.deviceName,
    recordedAt: latest.recordedAt,
    heartRateBpm: latest.heartRateBpm ?? null,
    restingHrBpm: latest.restingHrBpm ?? null,
    steps: latest.steps ?? null,
    sleepMinutes: latest.sleepMinutes ?? null,
    hrvMs: latest.hrvMs ?? null,
    recoveryScore: latest.recoveryScore ?? null,
  };
}
