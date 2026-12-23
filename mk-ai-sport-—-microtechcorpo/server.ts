import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { projectId?: string };
    firebaseProjectId = parsed.projectId ?? '';
  } catch {
    firebaseProjectId = '';
  }
}

const adminApp =
  getApps().length > 0
    ? getApp()
    : firebaseProjectId && firebaseProjectId !== 'remixed-project-id'
      ? initializeApp({ projectId: firebaseProjectId })
      : null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('Brak skonfigurowanego klucza GEMINI_API_KEY po stronie serwera.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// RFC 4648 Base32 & RFC 6238 TOTP Helpers (zero external crypto dependencies)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (let i = 0; i < buf.length; i += 1) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function decodeBase32(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function generateTotpCode(secretBase32: string, stepOffset = 0): string {
  const key = decodeBase32(secretBase32);
  const counter = Math.floor(Date.now() / 1000 / 30) + stepOffset;
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const hmac = createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1000000).padStart(6, '0');
}

function getTotpAesKey(): Buffer {
  const seed = process.env.TOTP_ENCRYPTION_KEY?.trim() || process.env.GEMINI_API_KEY?.trim() || firebaseProjectId || 'mk-ai-sport-totp-key';
  return createHash('sha256').update(seed).digest();
}

function encryptTotpSecret(secretBase32: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getTotpAesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}:${encrypted.toString('base64')}:${tag.toString('base64')}`;
}

function decryptTotpSecret(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 3) {
    throw new Error('Nieprawidłowy format zaszyfrowanego sekretu 2FA.');
  }
  const iv = Buffer.from(parts[0], 'base64');
  const encrypted = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const decipher = createDecipheriv('aes-256-gcm', getTotpAesKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

interface AuthedRequest extends Request {
  user?: DecodedIdToken;
}

async function requireFirebaseAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!adminApp) {
    res.status(503).json({ error: 'Usługa uwierzytelniania Firebase nie jest jeszcze skonfigurowana.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Brak tokenu autoryzacji Bearer.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Pusty token autoryzacji.' });
    return;
  }
  try {
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Wymagane zweryfikowane konto e-mail.' });
      return;
    }
    req.user = decoded;
    next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Nieprawidłowy token sesji.';
    res.status(401).json({ error: `Weryfikacja sesji nie powiodła się: ${msg}` });
  }
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('fc') ||
      host.startsWith('fd') ||
      host.startsWith('fe80') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function getIntegrationStatus() {
  const microkropelkaUrl = process.env.MICROKROPELKA_API_URL?.trim() || '';
  const mkExpressUrl = process.env.MK_EXPRESS_API_URL?.trim() || '';
  const marketplaceUrl = process.env.MARKETPLACE_API_URL?.trim() || '';

  return {
    microkropelka: {
      configured: Boolean(microkropelkaUrl && isSafeExternalUrl(microkropelkaUrl)),
      mode: microkropelkaUrl && isSafeExternalUrl(microkropelkaUrl) ? 'live' : 'demo',
      label: 'MICROKROPELKA Hydration API',
    },
    mkExpress: {
      configured: Boolean(mkExpressUrl && isSafeExternalUrl(mkExpressUrl)),
      mode: mkExpressUrl && isSafeExternalUrl(mkExpressUrl) ? 'live' : 'demo',
      label: 'MK EXPRESS Courier API',
    },
    marketplace: {
      configured: Boolean(marketplaceUrl && isSafeExternalUrl(marketplaceUrl)),
      mode: marketplaceUrl && isSafeExternalUrl(marketplaceUrl) ? 'live' : 'demo',
      label: 'MICROTECHCORPO Marketplace API',
    },
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
  };
}

function getWearableProviderStatus() {
  const garminConfigured = Boolean(process.env.GARMIN_CLIENT_ID?.trim());
  const fitbitConfigured = Boolean(process.env.FITBIT_CLIENT_ID?.trim());
  const huaweiConfigured = Boolean(process.env.HUAWEI_CLIENT_ID?.trim());

  return {
    providers: [
      {
        id: 'ble',
        name: 'Web Bluetooth BLE (Czujniki tętna 0x180D / Bateria 0x180F)',
        configured: true,
        mode: 'browser_native',
        requirement: 'Wymaga przeglądarki Chrome lub Edge oraz zgody użytkownika na parowanie Bluetooth.',
      },
      {
        id: 'apple_healthkit',
        name: 'Apple Watch (Apple HealthKit)',
        configured: false,
        mode: 'native_companion_required',
        requirement: 'Wymaga natywnej aplikacji iOS/watchOS z uprawnieniem HealthKit; w przeglądarce dostępny import eksportu.',
      },
      {
        id: 'google_health_connect',
        name: 'Wear OS / Samsung / Xiaomi (Google Health Connect)',
        configured: false,
        mode: 'native_companion_required',
        requirement: 'Wymaga aplikacji Android Health Connect SDK lub transmisji tętna przez profil BLE.',
      },
      {
        id: 'garmin',
        name: 'Garmin Health API',
        configured: garminConfigured,
        mode: garminConfigured ? 'oauth_ready' : 'setup_required',
        requirement: garminConfigured
          ? 'Klucz GARMIN_CLIENT_ID jest skonfigurowany na serwerze.'
          : 'Wymaga zmiennej środowiskowej GARMIN_CLIENT_ID na serwerze lub trybu BLE/importu pliku.',
      },
      {
        id: 'fitbit',
        name: 'Fitbit Web API',
        configured: fitbitConfigured,
        mode: fitbitConfigured ? 'oauth_ready' : 'setup_required',
        requirement: fitbitConfigured
          ? 'Klucz FITBIT_CLIENT_ID jest skonfigurowany na serwerze.'
          : 'Wymaga zmiennej środowiskowej FITBIT_CLIENT_ID na serwerze lub importu pliku.',
      },
      {
        id: 'huawei',
        name: 'Huawei Health Kit',
        configured: huaweiConfigured,
        mode: huaweiConfigured ? 'oauth_ready' : 'setup_required',
        requirement: huaweiConfigured
          ? 'Klucz HUAWEI_CLIENT_ID jest skonfigurowany na serwerze.'
          : 'Wymaga zmiennej środowiskowej HUAWEI_CLIENT_ID na serwerze lub importu pliku.',
      },
    ],
  };
}

const DEMO_CATALOG = [
  {
    id: 'mk-water-outdoor-2pack',
    provider: 'microkropelka',
    name: 'MICROKROPELKA Woda Plenerowa Schłodzona 2x750 ml',
    subtitle: 'Szybka dostawa na trasę biegu lub boisko — korek sportowy, Mg 120 mg/l',
    category: 'woda',
    subCategory: 'woda_plener',
    pricePln: 14.9,
    unit: 'dwupak 2x750 ml',
    volumeMl: 1500,
    calories: 0,
    proteinG: 0,
    outdoorReady: true,
    recommendedFor: ['biegowy', 'interwały', 'plener', 'zawody'],
    inStock: true,
    deliveryEta: '10–20 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/microkropelka_water_1795883531790.jpg',
  },
  {
    id: 'mk-water-6pack',
    provider: 'microkropelka',
    name: 'MICROKROPELKA Elektrolity Pro 6x750 ml',
    subtitle: 'Woda alkaliczna wysokozmineralizowana (Mg 120 mg/l, Ca 160 mg/l)',
    category: 'woda',
    subCategory: 'woda_plener',
    pricePln: 39.9,
    unit: 'zgrzewka 6x750 ml',
    volumeMl: 4500,
    calories: 0,
    proteinG: 0,
    outdoorReady: true,
    recommendedFor: ['biegowy', 'siłowy', 'plener'],
    inStock: true,
    deliveryEta: '15–30 min (MK Express)',
    imageUrl: '/src./assets/images/microkropelka_water_1795883531790.jpg',
  },
  {
    id: 'mk-isotonic-single-2',
    provider: 'microkropelka',
    name: 'MICROKROPELKA Izotonik Cytryna-Magnez 2x500 ml',
    subtitle: 'Natychmiastowe uzupełnienie sodu, potasu i magnezu w trakcie wysiłku',
    category: 'woda',
    subCategory: 'izotonik',
    pricePln: 13.5,
    unit: 'dwupak 2x500 ml',
    volumeMl: 1000,
    calories: 95,
    proteinG: 0,
    outdoorReady: true,
    recommendedFor: ['interwały', 'biegowy', 'plener', 'zawody'],
    inStock: true,
    deliveryEta: '10–20 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/microkropelka_water_1795883531790.jpg',
  },
  {
    id: 'mk-water-isotonic-12',
    provider: 'microkropelka',
    name: 'MICROKROPELKA Sport Izotonik Zero 12x500 ml',
    subtitle: 'Zbilansowana osmolalność do biegów i treningów interwałowych',
    category: 'woda',
    subCategory: 'izotonik',
    pricePln: 64.0,
    unit: 'zgrzewka 12x500 ml',
    volumeMl: 6000,
    calories: 10,
    proteinG: 0,
    outdoorReady: false,
    recommendedFor: ['interwały', 'biegowy', 'redukcja'],
    inStock: true,
    deliveryEta: '15–30 min (MK Express)',
    imageUrl: '/src./assets/images/microkropelka_water_1795883531790.jpg',
  },
  {
    id: 'mkexp-rtd-shake',
    provider: 'mk_express',
    name: 'Shake Proteinowy RTD Whey 35g Białka (330 ml)',
    subtitle: 'Gotowy do wypicia po treningu, bez laktozy i dodatku cukru — smak kakao',
    category: 'odzywianie',
    subCategory: 'bialko',
    pricePln: 13.9,
    unit: 'butelka 330 ml',
    volumeMl: 330,
    proteinG: 35,
    calories: 210,
    outdoorReady: true,
    recommendedFor: ['siłowy', 'masa', 'redukcja', 'plener'],
    inStock: true,
    deliveryEta: '15–25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-protein-shake',
    provider: 'mk_express',
    name: 'Izolat Białka Serwatkowego Whey Carbon 900g',
    subtitle: '27g białka w porcji, zero dodatku cukru, smak gorzka czekolada',
    category: 'odzywianie',
    subCategory: 'bialko',
    pricePln: 139.0,
    unit: 'opakowanie 900g',
    proteinG: 27,
    calories: 112,
    outdoorReady: false,
    recommendedFor: ['siłowy', 'redukcja', 'masa'],
    inStock: true,
    deliveryEta: '25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-wpc-vanilla',
    provider: 'mk_express',
    name: 'Koncentrat Białka WPC 80 Wanilia-Karmel 700g',
    subtitle: '24g pełnowartościowego białka + BCAA w każdej porcji 30g',
    category: 'odzywianie',
    subCategory: 'bialko',
    pricePln: 99.0,
    unit: 'opakowanie 700g',
    proteinG: 24,
    calories: 120,
    outdoorReady: false,
    recommendedFor: ['siłowy', 'masa', 'rekompozycja'],
    inStock: true,
    deliveryEta: '25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-creatine-electrolytes',
    provider: 'mk_express',
    name: 'Kreatyna Monohydrat + Elektrolity Recovery 300g',
    subtitle: 'Wsparcie siły, mocy mięśniowej i regeneracji powysiłkowej',
    category: 'odzywianie',
    subCategory: 'odzywka',
    pricePln: 69.0,
    unit: 'puszka 300g',
    proteinG: 0,
    calories: 12,
    outdoorReady: false,
    recommendedFor: ['siłowy', 'sila', 'masa', 'interwały'],
    inStock: true,
    deliveryEta: '25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-sandwich-chicken',
    provider: 'mk_express',
    name: 'Kanapka Sportowa z Kurczakiem Grillowanym i Awokado',
    subtitle: 'Pełnoziarnista ciabatta, 32g białka, świeży szpinak, sos jogurtowy',
    category: 'odzywianie',
    subCategory: 'kanapka',
    pricePln: 18.9,
    unit: 'sztuka 240g',
    proteinG: 32,
    calories: 440,
    outdoorReady: true,
    recommendedFor: ['siłowy', 'biegowy', 'plener', 'rekompozycja'],
    inStock: true,
    deliveryEta: '15–25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-wrap-salmon',
    provider: 'mk_express',
    name: 'Wrap Proteinowy z Łososiem, Twarożkiem i Rukolą',
    subtitle: 'Tortilla wysokobiałkowa, 29g białka, kwasy Omega-3 na regenerację',
    category: 'odzywianie',
    subCategory: 'kanapka',
    pricePln: 21.5,
    unit: 'sztuka 230g',
    proteinG: 29,
    calories: 420,
    outdoorReady: true,
    recommendedFor: ['biegowy', 'mobilność', 'plener', 'regeneracja'],
    inStock: true,
    deliveryEta: '15–25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-sandwich-vege',
    provider: 'mk_express',
    name: 'Kanapka Żytnia Vege z Hummusem i Tofu Wędzonym',
    subtitle: 'Roślinne białko 22g, pieczywo na zakwasie, papryka i kiełki',
    category: 'odzywianie',
    subCategory: 'kanapka',
    pricePln: 16.9,
    unit: 'sztuka 225g',
    proteinG: 22,
    calories: 390,
    outdoorReady: true,
    recommendedFor: ['wegetariańska', 'plener', 'biegowy'],
    inStock: true,
    deliveryEta: '15–25 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-protein-bars-3',
    provider: 'mk_express',
    name: 'Zestaw 3 Batonów Proteinowych 25g Białka (Zero Cukru)',
    subtitle: 'Smaki: brownie, orzech laskowy, słony karmel — idealne w plener',
    category: 'odzywianie',
    subCategory: 'przekaska',
    pricePln: 27.9,
    unit: 'zestaw 3x65g',
    proteinG: 25,
    calories: 225,
    outdoorReady: true,
    recommendedFor: ['plener', 'redukcja', 'siłowy', 'interwały'],
    inStock: true,
    deliveryEta: '15–20 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-energy-bites',
    provider: 'mk_express',
    name: 'Kulki Mocy Proteinowe Daktyl-Kakao-Whey (180g)',
    subtitle: 'Szybka energia przed lub w trakcie długiego treningu w terenie',
    category: 'odzywianie',
    subCategory: 'przekaska',
    pricePln: 15.5,
    unit: 'opakowanie 180g',
    proteinG: 18,
    calories: 310,
    outdoorReady: true,
    recommendedFor: ['biegowy', 'wytrzymalosc', 'plener', 'masa'],
    inStock: true,
    deliveryEta: '15–20 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkexp-recovery-box',
    provider: 'mk_express',
    name: 'Pakiet Regeneracja Ekspresowa MK',
    subtitle: '2x woda MICROKROPELKA + baton białkowy 25g + elektrolity w saszetkach',
    category: 'odzywianie',
    subCategory: 'zestaw',
    pricePln: 49.0,
    unit: 'zestaw',
    proteinG: 25,
    calories: 290,
    outdoorReady: true,
    recommendedFor: ['zawody', 'interwały', 'plener', 'siłowy'],
    inStock: true,
    deliveryEta: '20 min (Kurier MK Express)',
    imageUrl: '/src./assets/images/meal_bowl_premium_1795883532318.jpg',
  },
  {
    id: 'mkt-smart-kit',
    provider: 'marketplace',
    name: 'Zestaw Treningowy MICROTECHCORPO Carbon',
    subtitle: 'Taśmy oporowe PRO (3 poziomy) + bidon termiczny 750 ml',
    category: 'akcesoria',
    subCategory: 'sprzet',
    pricePln: 169.0,
    unit: 'zestaw',
    outdoorReady: false,
    inStock: true,
    deliveryEta: '24h (Partner Marketplace)',
    imageUrl: '/src./assets/images/mk_express_gear_1795883533755.jpg',
  },
  {
    id: 'mkt-foam-roller',
    provider: 'marketplace',
    name: 'Wałek do Rolowania Powięzi Carbon EPP',
    subtitle: 'Wysoka twardość do regeneracji potreningowej mięśni nóg i pleców',
    category: 'sprzet',
    subCategory: 'sprzet',
    pricePln: 119.0,
    unit: 'sztuka',
    outdoorReady: false,
    inStock: true,
    deliveryEta: '24h (Partner Marketplace)',
    imageUrl: '/src./assets/images/mk_express_gear_1795883533755.jpg',
  },
];

const CATALOG_BY_ID = new Map(DEMO_CATALOG.map((p) => [p.id, p]));

const DEMO_DISTRIBUTION_POINTS = [
  {
    id: 'pt-waw-centrum',
    name: 'Punkt MICROKROPELKA & MK Express — Warszawa Centrum',
    provider: 'mk_express',
    city: 'Warszawa',
    address: 'ul. Mokotowska 49, 00-542 Warszawa',
    hours: '06:00 – 23:00',
    waterStockStatus: 'Wysoki stan (tryb demo)',
    expressPickup: true,
  },
  {
    id: 'pt-waw-nadwisla',
    name: 'Strefa Nawodnienia MICROKROPELKA — Bulwary Wiślane',
    provider: 'microkropelka',
    city: 'Warszawa',
    address: 'Bulwar gen. Pattona, Pawilon Biegacza',
    hours: '24/7 Automat + Punkt odbioru',
    waterStockStatus: 'Dostępna woda schłodzona (tryb demo)',
    expressPickup: true,
  },
  {
    id: 'pt-krk-blonia',
    name: 'Hub MK Express — Kraków Błonia',
    provider: 'mk_express',
    city: 'Kraków',
    address: 'al. 3 Maja 15, 30-062 Kraków',
    hours: '07:00 – 22:00',
    waterStockStatus: 'Pełne zaopatrzenie (tryb demo)',
    expressPickup: true,
  },
  {
    id: 'pt-wro-olimp',
    name: 'Stacja MICROKROPELKA — Wrocław Pergola',
    provider: 'microkropelka',
    city: 'Wrocław',
    address: 'ul. Wystawowa 1, 51-618 Wrocław',
    hours: '06:30 – 22:00',
    waterStockStatus: 'Dostępna (tryb demo)',
    expressPickup: false,
  },
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Public Healthcheck
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'MK AI SPORT',
      integrations: getIntegrationStatus(),
    });
  });

  // Protected 2FA (TOTP) Setup & Verification
  app.post('/api/auth/2fa/setup', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const secretBytes = randomBytes(20);
      const secretBase32 = encodeBase32(secretBytes);
      const encryptedSecret = encryptTotpSecret(secretBase32);
      const email = encodeURIComponent(req.user?.email || 'zawodnik@mkaisport.pl');
      const otpauthUri = `otpauth://totp/MK%20AI%20SPORT:${email}?secret=${secretBase32}&issuer=MK%20AI%20SPORT&digits=6&period=30`;
      res.json({
        secretBase32,
        otpauthUri,
        encryptedSecret,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd generowania konfiguracji 2FA.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/auth/2fa/verify', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
    try {
      const { code, encryptedSecret } = req.body as { code?: string; encryptedSecret?: string };
      if (!code || !/^\d{6}$/.test(code.trim())) {
        res.status(400).json({ error: 'Kod 2FA musi składać się z dokładnie 6 cyfr.' });
        return;
      }
      if (!encryptedSecret || typeof encryptedSecret !== 'string') {
        res.status(400).json({ error: 'Brak zaszyfrowanej konfiguracji 2FA.' });
        return;
      }
      const secretBase32 = decryptTotpSecret(encryptedSecret);
      const cleanCode = code.trim();
      const valid = [-1, 0, 1].some((offset) => generateTotpCode(secretBase32, offset) === cleanCode);
      res.json({ valid });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd weryfikacji kodu 2FA.';
      res.status(400).json({ error: msg });
    }
  });

  // Protected Wearable Providers Status
  app.get('/api/wearables/providers', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
    res.json(getWearableProviderStatus());
  });

  // Protected AI Coach Chat (with optional real wearable telemetry)
  app.post('/api/ai/coach', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { message, profile, workouts, recentLogs, wearableSummary, history } = req.body as {
        message?: string;
        profile?: Record<string, unknown>;
        workouts?: Array<Record<string, unknown>>;
        recentLogs?: Array<Record<string, unknown>>;
        wearableSummary?: Record<string, unknown> | null;
        history?: Array<{ role: string; content: string }>;
      };

      if (!message || typeof message !== 'string' || message.trim().length === 0 || message.length > 2000) {
        res.status(400).json({ error: 'Wiadomość musi mieć od 1 do 2000 znaków.' });
        return;
      }

      const ai = getGeminiClient();
      const wearableContextLine = wearableSummary
        ? `- Ostatni odczyt z urządzenia wearable (${String(wearableSummary.deviceName || 'urządzenie')}): ${JSON.stringify(wearableSummary)}`
        : '- Dane z urządzenia wearable: brak podłączonych lub zsynchronizowanych odczytów.';

      const catalogRef = DEMO_CATALOG.filter((p) => p.provider !== 'marketplace')
        .map((p) => `${p.id}: ${p.name} (${p.pricePln} zł, ${p.subCategory || p.category})`)
        .join('\n');

      const systemInstruction = `Jesteś elitarnym trenerem AI platformy MK AI SPORT (ekosystem MICROTECHCORPO).
Odpowiadasz wyłącznie po polsku, konkretnie, profesjonalnie i bezpiecznie metodycznie.
Kontekst zawodnika:
- Poziom: ${String(profile?.sportLevel || 'średniozaawansowany')}
- Cel główny: ${String(profile?.primaryGoal || 'Poprawa formy i wydolności')}
- Masa ciała: ${String(profile?.weightKg || 75)} kg
- Kalorie dzienne: ${String(profile?.dailyCaloriesTarget || 2400)} kcal
- Alergie: ${JSON.stringify(profile?.allergies || [])}
- Aktualne treningi w planie: ${JSON.stringify((workouts || []).slice(0, 7).map((w) => ({ title: w.title, type: w.type, durationMin: w.durationMin, status: w.status })))}
- Ostatnie aktywności z dziennika: ${JSON.stringify((recentLogs || []).slice(0, 5).map((l) => ({ title: l.workoutTitle, durationMin: l.durationMin, rpe: l.rpe })))}
${wearableContextLine}

Dostępne produkty do ekspresowej dostawy przez MK Express (w tym dostawy wody w plener):
${catalogRef}

Zasady krytyczne:
1. Dostosowuj obciążenia do poziomu użytkownika i ostrzegaj przed przetrenowaniem przy wysokim RPE lub niskiej regeneracji/HRV z zegarka (jeśli takie dane są dostępne).
2. NIGDY nie stawiaj diagnoz medycznych ani nie interpretuj danych z zegarka jako badań lekarskich. Dane ze smartwatcha mają wyłącznie charakter sportowo-informacyjny.
3. Jeśli użytkownik prosi o przygotowanie lub zmianę treningu, wypełnij obiekt suggestedWorkout z konkretnymi ćwiczeniami (serie, powtórzenia, odpoczynek w sekundach, opcjonalny ciężar weightKg). Jeśli to zwykła rozmowa, ustaw hasSuggestedWorkout na false.
4. Jeśli użytkownik pyta o nawodnienie, trening plenerowy, białko, odżywki, regenerację, kanapki sportowe lub przekąski proteinowe (albo zaproponowałeś ciężki trening), możesz dodać 1–3 dopasowane pozycje w recommendedProducts używając wyłącznie dokładnych productId z powyższej listy (respektuj alergie!). W przeciwnym razie zwróć pustą tablicę [].`;

      const historyText = (history || [])
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Zawodnik' : 'Trener AI'}: ${m.content}`)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${historyText ? `Historia rozmowy:\n${historyText}\n\n` : ''}Nowa wiadomość zawodnika: ${message.trim()}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING, description: 'Odpowiedź trenera AI po polsku.' },
              hasSuggestedWorkout: { type: Type.BOOLEAN },
              suggestedWorkout: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  type: { type: Type.STRING },
                  durationMin: { type: Type.INTEGER },
                  intensity: { type: Type.STRING },
                  notes: { type: Type.STRING },
                  exercises: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        sets: { type: Type.INTEGER },
                        reps: { type: Type.STRING },
                        restSec: { type: Type.INTEGER },
                        weightKg: { type: Type.NUMBER },
                        notes: { type: Type.STRING },
                      },
                      required: ['name', 'sets', 'reps', 'restSec'],
                    },
                  },
                },
                required: ['title', 'type', 'durationMin', 'intensity', 'exercises'],
              },
              recommendedProducts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    quantity: { type: Type.INTEGER },
                  },
                  required: ['productId', 'reason', 'timing', 'quantity'],
                },
              },
            },
            required: ['reply', 'hasSuggestedWorkout'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const parsed = JSON.parse(raw) as {
        reply?: string;
        hasSuggestedWorkout?: boolean;
        suggestedWorkout?: unknown;
        recommendedProducts?: Array<{ productId: string; reason: string; timing: string; quantity: number }>;
      };
      if (Array.isArray(parsed.recommendedProducts)) {
        parsed.recommendedProducts = parsed.recommendedProducts
          .filter((r) => CATALOG_BY_ID.has(r.productId))
          .slice(0, 4)
          .map((r) => ({
            ...r,
            quantity: Math.min(10, Math.max(1, Math.round(Number(r.quantity) || 1))),
          }));
      }
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd połączenia z Gemini AI.';
      res.status(502).json({ error: msg });
    }
  });

  // Protected AI Coach Personalized Hydration / Protein / Snack Recommendations for MK Express
  app.post('/api/ai/coach-recommendations', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { profile, focusWorkout, isOutdoor, ambientTempC, recentAvgRpe, wearableSummary } = req.body as {
        profile?: Record<string, unknown>;
        focusWorkout?: { title?: string; type?: string; durationMin?: number; intensity?: string } | null;
        isOutdoor?: boolean;
        ambientTempC?: number;
        recentAvgRpe?: number | null;
        wearableSummary?: Record<string, unknown> | null;
      };

      const ai = getGeminiClient();
      const mkCatalog = DEMO_CATALOG.filter((p) => p.provider === 'microkropelka' || p.provider === 'mk_express');
      const catalogText = mkCatalog
        .map(
          (p) =>
            `- ${p.id} | ${p.name} | kat: ${p.subCategory} | ${p.pricePln.toFixed(2)} zł | białko: ${p.proteinG ?? 0}g | kcal: ${p.calories ?? 0} | plener: ${p.outdoorReady ? 'TAK' : 'NIE'}`
        )
        .join('\n');

      const tempClamped =
        typeof ambientTempC === 'number' && Number.isFinite(ambientTempC)
          ? Math.min(45, Math.max(-15, Math.round(ambientTempC)))
          : 20;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Dobierz indywidualny zestaw nawodnienia, odżywek białkowych/protein, kanapek sportowych i przekąsek proteinowych z katalogu MK Express dla zawodnika:
- Cel: ${String(profile?.primaryGoal || 'Poprawa formy')}
- Poziom: ${String(profile?.sportLevel || 'średniozaawansowany')}
- Masa ciała: ${String(profile?.weightKg || 75)} kg
- Dzienna kaloryczność: ${String(profile?.dailyCaloriesTarget || 2400)} kcal
- Preferencje dietetyczne: ${String(profile?.dietPreferences || 'zbilansowana sportowa')}
- Alergie (BEZWZGLĘDNIE WYKLUCZ): ${JSON.stringify(profile?.allergies || [])}
- Wykluczenia: ${JSON.stringify(profile?.exclusions || [])}
- Wybrany trening: ${focusWorkout ? `${focusWorkout.title} (${focusWorkout.type}, ${focusWorkout.durationMin} min, intensywność: ${focusWorkout.intensity})` : 'Ogólny dzień treningowy'}
- Trening plenerowy (na zewnątrz): ${isOutdoor ? `TAK (temperatura ok. ${tempClamped}°C)` : 'NIE (hala / siłownia / dom)'}
- Średnie ostatnie RPE: ${recentAvgRpe ?? 'brak'}
- Dane ze smartwatcha: ${wearableSummary ? JSON.stringify(wearableSummary) : 'brak'}

Katalog MK Express (używaj WYŁĄCZNIE tych productId):
${catalogText}

Wybierz 3–5 najlepiej dopasowanych produktów (zawsze uwzględnij wodę/elektrolity przy treningu plenerowym, białko/odżywkę oraz kanapkę lub przekąskę proteinową zgodną z celem i dietą). Nie stawiaj diagnoz medycznych.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              hydrationTargetMl: { type: Type.INTEGER },
              outdoorWaterMlPerHour: { type: Type.INTEGER },
              proteinTargetG: { type: Type.INTEGER },
              carbsTargetG: { type: Type.INTEGER },
              postWorkoutWindowNote: { type: Type.STRING },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    timing: { type: Type.STRING },
                    quantity: { type: Type.INTEGER },
                  },
                  required: ['productId', 'reason', 'timing', 'quantity'],
                },
              },
            },
            required: [
              'summary',
              'hydrationTargetMl',
              'outdoorWaterMlPerHour',
              'proteinTargetG',
              'carbsTargetG',
              'postWorkoutWindowNote',
              'recommendations',
            ],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim()) as {
        summary: string;
        hydrationTargetMl: number;
        outdoorWaterMlPerHour: number;
        proteinTargetG: number;
        carbsTargetG: number;
        postWorkoutWindowNote: string;
        recommendations?: Array<{ productId: string; reason: string; timing: string; quantity: number }>;
      };

      parsed.recommendations = (parsed.recommendations || [])
        .filter((r) => CATALOG_BY_ID.has(r.productId))
        .slice(0, 6)
        .map((r) => ({
          ...r,
          quantity: Math.min(10, Math.max(1, Math.round(Number(r.quantity) || 1))),
        }));

      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd generowania zaleceń AI Trenera.';
      res.status(502).json({ error: msg });
    }
  });

  // Protected Voice Command Parser
  app.post('/api/ai/voice-command', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { transcript } = req.body as { transcript?: string };
      if (!transcript || typeof transcript !== 'string' || transcript.trim().length === 0 || transcript.length > 500) {
        res.status(400).json({ error: 'Wymagana transkrypcja głosowa (1–500 znaków).' });
        return;
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Przeanalizuj komendę głosową sportowca podczas treningu i przypisz odpowiednią akcję systemową: "${transcript.trim()}"`,
        config: {
          systemInstruction: `Rozpoznajesz polskie komendy głosowe w aplikacji sportowej MK AI SPORT.
Dozwolone akcje (action):
- START_WORKOUT (np. "rozpocznij trening", "start treningu")
- FINISH_WORKOUT (np. "zakończ trening", "koniec ćwiczeń")
- NEXT_EXERCISE (np. "pokaż następne ćwiczenie", "kolejne ćwiczenie")
- ORDER_WATER (np. "zamów wodę", "woda na trening plenerowy", "potrzebuję wody microkropelka")
- ORDER_PROTEIN (np. "zamów białko", "zamów odżywkę", "zamów shake proteinowy", "proteiny")
- ORDER_SNACKS (np. "zamów kanapkę", "zamów przekąskę proteinową", "baton białkowy")
- FIND_MK_EXPRESS (np. "znajdź najbliższy punkt mk express", "gdzie jest punkt odbioru")
- OPEN_SOS (np. "pomoc", "uruchom sos", "kontuzja")
- OPEN_DEVICES (np. "moje urządzenia", "połącz zegarek", "pokaż tętno")
- COACH_QUESTION (każde inne pytanie treningowe/dietetyczne)
Zwróć krótką, naturalną odpowiedź głosową po polsku (spokenReply) bez znaków specjalnych.`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              action: {
                type: Type.STRING,
                description:
                  'START_WORKOUT | FINISH_WORKOUT | NEXT_EXERCISE | ORDER_WATER | ORDER_PROTEIN | ORDER_SNACKS | FIND_MK_EXPRESS | OPEN_SOS | OPEN_DEVICES | COACH_QUESTION',
              },
              spokenReply: { type: Type.STRING },
            },
            required: ['action', 'spokenReply'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd przetwarzania komendy głosowej.';
      res.status(502).json({ error: msg });
    }
  });

  // Protected 7-Day AI Meal Plan Generator (Configurable slots, macro split & training goal)
  app.post('/api/ai/meal-plan', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { profile, workouts, dietConfig } = req.body as {
        profile?: {
          dailyCaloriesTarget?: number;
          mealsPerDay?: number;
          dietPreferences?: string;
          allergies?: string[];
          exclusions?: string[];
          primaryGoal?: string;
          weightKg?: number;
          sportLevel?: string;
        };
        dietConfig?: {
          goalMode?: string;
          trainingTime?: string;
          proteinPct?: number;
          carbsPct?: number;
          fatPct?: number;
          trainingDayBonusKcal?: number;
          restDayDeltaKcal?: number;
        };
        workouts?: Array<{ dayOfWeek: number; title: string; type: string; intensity: string; durationMin: number }>;
      };

      const ai = getGeminiClient();
      const targetCalories = Math.min(7500, Math.max(1200, Math.round(Number(profile?.dailyCaloriesTarget) || 2400)));
      const mealsCount = Math.min(6, Math.max(3, Math.round(Number(profile?.mealsPerDay) || 5)));
      const allergies = (profile?.allergies || []).slice(0, 20).join(', ') || 'brak';
      const exclusions = (profile?.exclusions || []).slice(0, 30).join(', ') || 'brak';
      const preferences = String(profile?.dietPreferences || 'zbilansowana sportowa').slice(0, 200);
      const goal = String(profile?.primaryGoal || 'budowa formy i wydolności').slice(0, 160);

      const slotsByCount: Record<number, string[]> = {
        3: ['Śniadanie', 'Obiad', 'Kolacja'],
        4: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Kolacja'],
        5: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Przekąska', 'Kolacja'],
        6: ['Śniadanie', 'Drugie śniadanie', 'Obiad', 'Przekąska', 'Posiłek potreningowy', 'Kolacja'],
      };
      const slotNames = slotsByCount[mealsCount] || slotsByCount[5];

      const proteinPct = Math.min(50, Math.max(15, Math.round(Number(dietConfig?.proteinPct) || 28)));
      const carbsPct = Math.min(65, Math.max(10, Math.round(Number(dietConfig?.carbsPct) || 47)));
      const fatPct = Math.max(15, 100 - proteinPct - carbsPct);
      const trainingBonus = Math.min(900, Math.max(0, Math.round(Number(dietConfig?.trainingDayBonusKcal) || 200)));
      const restDelta = Math.min(600, Math.max(0, Math.round(Number(dietConfig?.restDayDeltaKcal) || 150)));
      const goalModeLabel = dietConfig?.goalMode || 'rekompozycja';
      const trainingTimeLabel = dietConfig?.trainingTime || 'wieczor';

      const dayNames = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
      const workoutSchedule = dayNames
        .map((name, idx) => {
          const dayWorkouts = (workouts || []).filter((w) => w.dayOfWeek === idx);
          const dayKcal =
            dayWorkouts.length > 0
              ? Math.min(7500, targetCalories + trainingBonus)
              : Math.max(1200, targetCalories - restDelta);
          return `${idx}: ${name} (cel ${dayKcal} kcal) — ${
            dayWorkouts.length > 0
              ? dayWorkouts.map((w) => `${w.title} (${w.type}, ${w.intensity}, ${w.durationMin} min)`).join(', ')
              : 'Dzień regeneracji'
          }`;
        })
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Wygeneruj kompletny 7-dniowy jadłospis sportowy (dni 0..6) w języku polskim, zsynchronizowany z poniższym planem treningowym:
${workoutSchedule}

Konfiguracja dietetyczna AI:
- Cel zawodnika: ${goal} (tryb: ${goalModeLabel})
- Poziom sportowy: ${String(profile?.sportLevel || 'średniozaawansowany')}, masa: ${String(profile?.weightKg || 75)} kg
- Typowa pora treningu: ${trainingTimeLabel} (dopasuj posiłki około-treningowe z łatwostrawnymi węglowodanami i białkiem!)
- Bazowa kaloryczność dzienna: ${targetCalories} kcal (dzień treningowy +${trainingBonus} kcal, dzień regeneracji -${restDelta} kcal)
- Docelowy rozkład makroskładników: Białko ~${proteinPct}%, Węglowodany ~${carbsPct}%, Tłuszcze ~${fatPct}%
- Preferencje: ${preferences}
- Alergie (BEZWZGLĘDNIE WYKLUCZYĆ): ${allergies}
- Wykluczone produkty (BEZWZGLĘDNIE WYKLUCZYĆ): ${exclusions}
- Każdy dzień MUSI mieć dokładnie ${slotNames.length} posiłków o nazwach slotów: ${slotNames.map((s) => `"${s}"`).join(', ')}.
- Każdy posiłek zawiera składniki (name, quantity jako liczba, unit np. "g", "ml", "szt", category np. "Nabiał", "Mięso i ryby", "Zboża", "Warzywa i owoce", "Zdrowe tłuszcze") oraz zwięzłą instrukcję przygotowania.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              days: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    dayIndex: { type: Type.INTEGER },
                    dayName: { type: Type.STRING },
                    targetCalories: { type: Type.INTEGER },
                    meals: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          slot: { type: Type.STRING },
                          title: { type: Type.STRING },
                          calories: { type: Type.INTEGER },
                          proteinG: { type: Type.INTEGER },
                          carbsG: { type: Type.INTEGER },
                          fatG: { type: Type.INTEGER },
                          prepTimeMin: { type: Type.INTEGER },
                          instructions: { type: Type.STRING },
                          ingredients: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                name: { type: Type.STRING },
                                quantity: { type: Type.NUMBER },
                                unit: { type: Type.STRING },
                                category: { type: Type.STRING },
                              },
                              required: ['name', 'quantity', 'unit', 'category'],
                            },
                          },
                        },
                        required: ['slot', 'title', 'calories', 'proteinG', 'carbsG', 'fatG', 'prepTimeMin', 'instructions', 'ingredients'],
                      },
                    },
                  },
                  required: ['dayIndex', 'dayName', 'targetCalories', 'meals'],
                },
              },
            },
            required: ['days'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"days":[]}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd generowania planu żywieniowego.';
      res.status(502).json({ error: msg });
    }
  });

  // Protected Single Meal Alternative Generator
  app.post('/api/ai/meal-alternative', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { slot, currentTitle, targetCalories, profile } = req.body as {
        slot?: string;
        currentTitle?: string;
        targetCalories?: number;
        profile?: {
          dietPreferences?: string;
          allergies?: string[];
          exclusions?: string[];
        };
      };

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Zaproponuj zupełnie inne, alternatywne danie po polsku na slot "${slot || 'Obiad'}" zamiast "${currentTitle || ''}".
Docelowa kaloryczność posiłku: około ${Number(targetCalories) || 600} kcal.
Preferencje: ${profile?.dietPreferences || 'zbilansowana sportowa'}.
Alergie (WYKLUCZ): ${(profile?.allergies || []).join(', ') || 'brak'}.
Wykluczenia (WYKLUCZ): ${(profile?.exclusions || []).join(', ') || 'brak'}.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              slot: { type: Type.STRING },
              title: { type: Type.STRING },
              calories: { type: Type.INTEGER },
              proteinG: { type: Type.INTEGER },
              carbsG: { type: Type.INTEGER },
              fatG: { type: Type.INTEGER },
              prepTimeMin: { type: Type.INTEGER },
              instructions: { type: Type.STRING },
              ingredients: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unit: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['name', 'quantity', 'unit', 'category'],
                },
              },
            },
            required: ['slot', 'title', 'calories', 'proteinG', 'carbsG', 'fatG', 'prepTimeMin', 'instructions', 'ingredients'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd generowania alternatywnego posiłku.';
      res.status(502).json({ error: msg });
    }
  });

  // Protected AI Pantry Scanner (Vision)
  app.post('/api/ai/pantry-scan', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { imageBase64, mimeType, contextLocation } = req.body as {
        imageBase64?: string;
        mimeType?: string;
        contextLocation?: string;
      };

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'Brak danych obrazu do analizy.' });
        return;
      }
      if (!mimeType || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        res.status(400).json({ error: 'Obsługiwane formaty obrazów to JPEG, PNG lub WEBP.' });
        return;
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: cleanBase64,
              },
            },
            {
              text: `Przeanalizuj zdjęcie (${contextLocation || 'lodówka / spiżarnia'}) i rozpoznaj widoczne produkty spożywcze po polsku.
Dla każdego produktu oszacuj ilość, jednostkę (np. g, ml, szt, op) oraz poziom pewności rozpoznania confidence od 0.0 do 1.0.
KRYTYCZNE: Jeśli produkt jest częściowo zasłonięty, nieostry, nieczytelna etykieta lub trudny do jednoznacznej identyfikacji, ustaw confidence < 0.80, needsConfirmation = true i dodaj krótkie pytanie w polu clarificationQuestion (np. "Czy to jogurt naturalny czy śmietana?"). Nigdy nie zgaduj z fałszywą pewnością!`,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unit: { type: Type.STRING },
                    category: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    needsConfirmation: { type: Type.BOOLEAN },
                    clarificationQuestion: { type: Type.STRING },
                  },
                  required: ['name', 'quantity', 'unit', 'category', 'confidence', 'needsConfirmation'],
                },
              },
            },
            required: ['summary', 'items'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{"summary":"","items":[]}').trim());
      res.json(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd analizy obrazu spiżarni.';
      res.status(502).json({ error: msg });
    }
  });

  // MICROTECHCORPO Ecosystem Integration Status & Catalog
  app.get('/api/ecosystem/status', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
    res.json(getIntegrationStatus());
  });

  app.get('/api/ecosystem/catalog', requireFirebaseAuth, async (_req: AuthedRequest, res: Response) => {
    const status = getIntegrationStatus();
    res.json({
      mode: status.microkropelka.configured || status.mkExpress.configured || status.marketplace.configured ? 'hybrid' : 'demo',
      integrations: status,
      products: DEMO_CATALOG,
      distributionPoints: DEMO_DISTRIBUTION_POINTS,
      demoNotice:
        'Zewnętrzne końcówki API partnerów MICROKROPELKA / MK EXPRESS / MARKETPLACE nie są podłączone w zmiennych środowiskowych serwera — aktywny jawny tryb demonstracyjny.',
    });
  });

  // Dedicated MK Express API Status & Capabilities (zero secret exposure)
  app.get('/api/mk-express/status', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
    const mkUrl = process.env.MK_EXPRESS_API_URL?.trim() || '';
    const endpointConfigured = Boolean(mkUrl && isSafeExternalUrl(mkUrl));
    res.json({
      provider: 'mk_express',
      label: 'MK EXPRESS Courier & Outdoor Dispatch API',
      mode: endpointConfigured ? 'live' : 'demo',
      endpointConfigured,
      apiKeyConfigured: Boolean(process.env.MK_EXPRESS_API_KEY?.trim()),
      webhookConfigured: Boolean(process.env.MK_EXPRESS_WEBHOOK_SECRET?.trim()),
      supportedDeliveryModes: [
        { id: 'outdoor_gps', label: 'Dostawa na trening plenerowy (punkt GPS)', eta: '10–20 min' },
        { id: 'address', label: 'Dostawa kurierem pod adres', eta: '15–30 min' },
        { id: 'pickup_point', label: 'Odbiór w punkcie MK Express / MICROKROPELKA', eta: '5–10 min' },
      ],
      supportedCategories: [
        'Woda i elektrolity MICROKROPELKA',
        'Odżywki, proteiny i białka',
        'Kanapki sportowe i wrapy',
        'Przekąski proteinowe i batony',
      ],
      privacyGuarantee:
        'API MK Express otrzymuje wyłącznie zanonimizowane ID produktów, ilości, region oraz punkt dostawy za Twoją zgodą. Dane zdrowotne, tętno, alergie i dziennik treningowy nigdy nie opuszczają Twojego konta.',
      activeHubsCount: DEMO_DISTRIBUTION_POINTS.length,
      apiVersion: 'v2.1-mtc',
    });
  });

  // Dedicated MK Express Outdoor / Coach-Recommended Order Dispatch API
  app.post('/api/mk-express/outdoor-order', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { items, deliveryMode, deliveryAddress, landmark, region, gpsConsent, gps, workoutContext } = req.body as {
        items?: Array<{ productId: string; name: string; quantity: number; unitPricePln: number; category: string }>;
        deliveryMode?: 'outdoor_gps' | 'address' | 'pickup_point';
        deliveryAddress?: string;
        landmark?: string;
        region?: string;
        gpsConsent?: boolean;
        gps?: { lat?: number; lng?: number } | null;
        workoutContext?: 'plener' | 'silownia' | 'regeneracja' | 'zalecenie_ai';
      };

      const validMode =
        deliveryMode && ['outdoor_gps', 'address', 'pickup_point'].includes(deliveryMode)
          ? deliveryMode
          : 'address';

      const validContext =
        workoutContext && ['plener', 'silownia', 'regeneracja', 'zalecenie_ai'].includes(workoutContext)
          ? workoutContext
          : 'plener';

      if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
        res.status(400).json({ error: 'Zamówienie MK Express musi zawierać od 1 do 30 pozycji.' });
        return;
      }

      const cleanAddress = typeof deliveryAddress === 'string' ? deliveryAddress.trim().slice(0, 200) : '';
      const cleanLandmark = typeof landmark === 'string' ? landmark.trim().slice(0, 140) : '';
      if (cleanAddress.length < 3) {
        res.status(400).json({ error: 'Podaj adres, nazwę parku lub punkt GPS dostawy (min. 3 znaki).' });
        return;
      }

      let safeGps: { lat: number; lng: number } | undefined;
      if (gpsConsent === true && gps && typeof gps.lat === 'number' && typeof gps.lng === 'number') {
        if (
          Number.isFinite(gps.lat) &&
          Number.isFinite(gps.lng) &&
          gps.lat >= -90 &&
          gps.lat <= 90 &&
          gps.lng >= -180 &&
          gps.lng <= 180
        ) {
          safeGps = {
            lat: Number(gps.lat.toFixed(5)),
            lng: Number(gps.lng.toFixed(5)),
          };
        }
      }

      // Compute authoritative server-side totals using canonical catalog prices when present
      let totalPln = 0;
      const sanitizedItems = items.map((item) => {
        const productId = String(item.productId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const qty = Math.min(50, Math.max(1, Math.round(Number(item.quantity) || 1)));
        const canonical = CATALOG_BY_ID.get(productId);
        const unitPrice = canonical
          ? canonical.pricePln
          : Math.min(5000, Math.max(0, Number(item.unitPricePln) || 0));
        totalPln += qty * unitPrice;
        return { productId: productId || 'custom', quantity: qty, unitPricePln: unitPrice };
      });

      const cleanRegion = (typeof region === 'string' && region.trim() ? region.trim() : 'Polska').slice(0, 60);
      const dispatchId = `MKE-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString('hex').toUpperCase()}`;
      const estimatedMinutes = validMode === 'pickup_point' ? 10 : validMode === 'outdoor_gps' ? 16 : 24;

      // Privacy-preserving dispatch payload (zero health/diet/HR/allergy fields)
      const outboundPayload = {
        dispatchId,
        provider: 'mk_express' as const,
        deliveryMode: validMode,
        deliveryRegion: cleanRegion,
        destinationLabel: cleanAddress,
        ...(cleanLandmark ? { landmark: cleanLandmark } : {}),
        ...(safeGps ? { gps: safeGps } : {}),
        workoutContext: validContext,
        items: sanitizedItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      };

      const preview = {
        provider: 'mk_express' as const,
        deliveryMode: validMode,
        deliveryRegion: cleanRegion,
        workoutContext: validContext,
        itemCount: sanitizedItems.reduce((a, b) => a + b.quantity, 0),
        gpsAttached: Boolean(safeGps),
        healthDataForwarded: false as const,
      };

      const mkUrl = process.env.MK_EXPRESS_API_URL?.trim() || '';
      const mkKey = process.env.MK_EXPRESS_API_KEY?.trim() || '';

      if (mkUrl && isSafeExternalUrl(mkUrl)) {
        const externalRes = await fetch(mkUrl, {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            'Content-Type': 'application/json',
            'X-MTC-Dispatch-Id': dispatchId,
            ...(mkKey ? { Authorization: `Bearer ${mkKey}` } : {}),
          },
          body: JSON.stringify(outboundPayload),
        });
        if (!externalRes.ok) {
          res.status(502).json({
            error: `Zewnętrzne API MK Express odrzuciło zlecenie (${externalRes.status}).`,
          });
          return;
        }
        res.json({
          mode: 'live',
          status: 'live_submitted',
          dispatchId,
          estimatedMinutes,
          totalPln: Number(totalPln.toFixed(2)),
          deliveryMode: validMode,
          message: `Zlecenie ${dispatchId} przekazane do aktywnego API MK Express (szacowany czas: ok. ${estimatedMinutes} min).`,
          forwardedPayloadPreview: preview,
        });
        return;
      }

      res.json({
        mode: 'demo',
        status: 'demo_submitted',
        dispatchId,
        estimatedMinutes,
        totalPln: Number(totalPln.toFixed(2)),
        deliveryMode: validMode,
        message: `Zlecenie ${dispatchId} zapisane w trybie demonstracyjnym MK Express API (skonfiguruj MK_EXPRESS_API_URL na serwerze, aby wysyłać na żywo).`,
        forwardedPayloadPreview: preview,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd wysyłania zlecenia MK Express.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ecosystem/order', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
    try {
      const { provider, items, deliveryAddress, region } = req.body as {
        provider?: 'microkropelka' | 'mk_express' | 'marketplace';
        items?: Array<{ productId: string; name: string; quantity: number; unitPricePln: number; category: string }>;
        deliveryAddress?: string;
        region?: string;
      };

      if (!provider || !['microkropelka', 'mk_express', 'marketplace'].includes(provider)) {
        res.status(400).json({ error: 'Nieprawidłowy dostawca ekosystemu.' });
        return;
      }
      if (!Array.isArray(items) || items.length === 0 || items.length > 30) {
        res.status(400).json({ error: 'Zamówienie musi zawierać od 1 do 30 pozycji.' });
        return;
      }
      if (!deliveryAddress || typeof deliveryAddress !== 'string' || deliveryAddress.trim().length < 5) {
        res.status(400).json({ error: 'Podaj poprawny adres dostawy (min. 5 znaków).' });
        return;
      }

      const status = getIntegrationStatus();
      const targetConfig =
        provider === 'microkropelka'
          ? { url: process.env.MICROKROPELKA_API_URL, key: process.env.MICROKROPELKA_API_KEY, live: status.microkropelka.configured }
          : provider === 'mk_express'
            ? { url: process.env.MK_EXPRESS_API_URL, key: process.env.MK_EXPRESS_API_KEY, live: status.mkExpress.configured }
            : { url: process.env.MARKETPLACE_API_URL, key: process.env.MARKETPLACE_API_KEY, live: status.marketplace.configured };

      const validatedItems = items.map((item) => {
        const pid = String(item.productId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const qty = Math.min(50, Math.max(1, Math.round(Number(item.quantity) || 1)));
        const canonical = CATALOG_BY_ID.get(pid);
        const price = canonical ? canonical.pricePln : Math.min(5000, Math.max(0, Number(item.unitPricePln) || 0));
        return { productId: pid || 'custom', quantity: qty, unitPricePln: price };
      });
      const totalPln = validatedItems.reduce((acc, item) => acc + item.quantity * item.unitPricePln, 0);
      const dispatchId = `MTC-${Date.now().toString(36).toUpperCase()}`;

      // Privacy boundary: ONLY anonymized product quantities and delivery region are forwarded—NEVER health/training/diet data
      if (targetConfig.live && targetConfig.url && isSafeExternalUrl(targetConfig.url)) {
        const externalRes = await fetch(targetConfig.url, {
          method: 'POST',
          signal: AbortSignal.timeout(10000),
          headers: {
            'Content-Type': 'application/json',
            ...(targetConfig.key ? { Authorization: `Bearer ${targetConfig.key}` } : {}),
          },
          body: JSON.stringify({
            dispatchId,
            provider,
            items: validatedItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
            deliveryRegion: (region || 'Polska').slice(0, 60),
          }),
        });
        if (!externalRes.ok) {
          res.status(502).json({ error: `Zewnętrzne API ${provider} odrzuciło zlecenie (${externalRes.status}).` });
          return;
        }
        res.json({
          mode: 'live',
          status: 'live_submitted',
          dispatchId,
          totalPln: Number(totalPln.toFixed(2)),
          message: `Zamówienie ${dispatchId} przekazane do aktywnego API partnera.`,
        });
        return;
      }

      res.json({
        mode: 'demo',
        status: 'demo_submitted',
        dispatchId,
        totalPln: Number(totalPln.toFixed(2)),
        message: `Zamówienie ${dispatchId} zapisane w trybie demonstracyjnym (brak skonfigurowanego zewnętrznego API partnera).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Błąd składania zamówienia.';
      res.status(500).json({ error: msg });
    }
  });

  // Aggregated Anonymized Demand Forecast (Zero Private Health/Diet/Training Data)
  app.get('/api/analytics/demand', requireFirebaseAuth, (_req: AuthedRequest, res: Response) => {
    res.json({
      privacyGuarantee:
        'Raport zawiera wyłącznie zagregowane wolumeny produktów i nawodnienia według obszarów dostaw. Dane zdrowotne, treningowe i jadłospisy użytkowników nie są przekazywane partnerom.',
      regionalForecast: [
        { region: 'Warszawa Centrum', waterLiters7d: 1840, expressOrders7d: 142, recommendedCouriers: 6, trendPct: 14 },
        { region: 'Warszawa Bulwary', waterLiters7d: 1290, expressOrders7d: 98, recommendedCouriers: 4, trendPct: 21 },
        { region: 'Kraków Błonia', waterLiters7d: 960, expressOrders7d: 74, recommendedCouriers: 3, trendPct: 9 },
        { region: 'Wrocław Pergola', waterLiters7d: 720, expressOrders7d: 53, recommendedCouriers: 3, trendPct: 11 },
      ],
      topCategories: [
        { category: 'Woda i elektrolity MICROKROPELKA', sharePct: 48, projectedGrowthPct: 18 },
        { category: 'Żywienie sportowe MK Express', sharePct: 27, projectedGrowthPct: 12 },
        { category: 'Akcesoria treningowe Marketplace', sharePct: 16, projectedGrowthPct: 7 },
        { category: 'Sprzęt regeneracyjny', sharePct: 9, projectedGrowthPct: 5 },
      ],
    });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // In Vite 8 middlewareMode with HMR/WS disabled, Vite still serves /@vite/client
    // which attempts a WebSocket connection to port 24678. Serve a clean WS-free shim
    // preserving full dev CSS injection (updateStyle/removeStyle) and import.meta.hot API.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const [pathname, search = ''] = url.split('?');
  const [cleanPath, hash = ''] = pathname.split('#');
  const qs = search ? search + '&' + queryToInject : queryToInject;
  return cleanPath + '?' + qs + (hash ? '#' + hash : '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`MK AI SPORT server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MK AI SPORT server:', err);
  process.exit(1);
});
