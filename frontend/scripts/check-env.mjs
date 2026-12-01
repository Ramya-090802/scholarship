/**
 * Frontend Environment Secret Guard
 * Fails if any forbidden secret/backend variable name appears in frontend/.env* files.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

const FORBIDDEN_EXACT = new Set([
  'JWT_SECRET',
  'MONGODB_URI',
  'MONGO_URI',
  'GOOGLE_CLIENT_SECRET',
  'BANK_DATA_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'GEMINI_API_KEY',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'EMAIL_PASS',
  'DATABASE_URL',
  'DB_PASSWORD',
]);

const FORBIDDEN_PATTERNS = [
  /JWT_SECRET/i,
  /MONGODB/i,
  /MONGO_URI/i,
  /^VITE_.*SECRET/i,
  /_SECRET$/i,
  /CLIENT_SECRET/i,
  /^SMTP_/i,
  /_SMTP_/i,
  /PASSWORD/i,
  /PRIVATE_KEY/i,
  /API_KEY/i,
  /BANK_DATA_KEY/i,
];

function isForbiddenKey(key) {
  const normalized = key.trim();
  const withoutVitePrefix = normalized.replace(/^VITE_/i, '');
  if (FORBIDDEN_EXACT.has(normalized) || FORBIDDEN_EXACT.has(withoutVitePrefix)) {
    return true;
  }
  return FORBIDDEN_PATTERNS.some(
    (pattern) => pattern.test(normalized) || pattern.test(withoutVitePrefix)
  );
}

const envFiles = fs
  .readdirSync(frontendRoot)
  .filter((name) => name === '.env' || name.startsWith('.env.'));

const violations = [];

for (const fileName of envFiles) {
  const fullPath = path.join(frontendRoot, fileName);
  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) continue;

  const lines = fs.readFileSync(fullPath, 'utf8').split(/\r?\n/);
  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;

    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) return;

    const key = line.slice(0, eqIdx).trim();
    if (isForbiddenKey(key)) {
      violations.push({ fileName, lineNumber: index + 1, key });
    }
  });
}

if (violations.length > 0) {
  console.error('\n❌ SECURITY CHECK FAILED: Forbidden secret variable name found in frontend env file(s):');
  for (const v of violations) {
    console.error(`   - frontend/${v.fileName}:${v.lineNumber} -> ${v.key}`);
  }
  console.error('Remove all secrets/backend variables from frontend/.env* files immediately.\n');
  process.exit(1);
}

console.log(`✅ Frontend env security check passed (${envFiles.length} env file(s) scanned, 0 forbidden keys).`);
