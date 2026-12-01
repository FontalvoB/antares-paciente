// Keep the existing record, but only select Agentic through an explicit release.
import { readFileSync } from 'node:fs';

const legacyBundle = 'com.coppadresd.mobile';
const legacyGateway = 'https://erp.coppadresd.com';
const legacyWeb = ['https://coppadresd.com', 'https://www.coppadresd.com'];
const matches = (value, origin) => value === origin || value === origin + '/';

function rejectUpload(reason) {
  console.error('TestFlight upload blocked: ' + reason);
  process.exit(1);
}

const [, , manifestPath, bundleIdentifier, lane = 'legacy'] = process.argv;
if (bundleIdentifier !== legacyBundle) {
  rejectUpload('the bundle identifier does not match the existing iOS app record');
}

let target;
try {
  target = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch {
  rejectUpload('the release destination manifest is missing or unreadable');
}

if (target?.schema !== 1 || target.mode !== 'production') {
  rejectUpload('the manifest does not describe a supported production build');
}

if (lane === 'agentic') {
  if (!matches(target.gateway, 'https://erp.agenticwellness.ai')
      || !['https://agenticwellness.ai', 'https://www.agenticwellness.ai'].some(origin => matches(target.web, origin))
      || !matches(target.paidWelcome, 'https://agenticwellness.ai')) {
    rejectUpload('the Agentic release requires the production gateway, website and exact welcome-link origin');
  }
  console.log('Agentic Wellness TestFlight destination verified.');
  process.exit(0);
}

if (lane !== 'legacy') rejectUpload('unknown release lane');

if (!matches(target.gateway, legacyGateway) ||
    !legacyWeb.some(origin => matches(target.web, origin)) || target.paidWelcome) {
  rejectUpload('the web payload does not target both legacy Copp Adresd origins');
}

console.log('Legacy TestFlight destination verified.');
