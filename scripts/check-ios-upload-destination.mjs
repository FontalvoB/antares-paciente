// Verifica el destino del build. `auto` lo deduce del manifiesto para que un
// push a `dev` publique sin depender de una casilla manual en el workflow.
import { readFileSync } from 'node:fs';

const legacyBundle = 'com.coppadresd.mobile';
const legacyGateway = 'https://erp.coppadresd.com';
const legacyWeb = ['https://coppadresd.com', 'https://www.coppadresd.com'];
const agenticGateway = 'https://erp.agenticwellness.ai';
const agenticWeb = ['https://agenticwellness.ai', 'https://www.agenticwellness.ai'];
const matches = (value, origin) => value === origin || value === origin + '/';
const lanes = new Set(['auto', 'legacy', 'agentic']);

function rejectUpload(reason) {
  console.error('TestFlight upload blocked: ' + reason);
  process.exit(1);
}

const [, , manifestPath, bundleIdentifier, requestedLane = 'legacy'] = process.argv;
if (!lanes.has(requestedLane)) {
  rejectUpload('unknown release lane');
}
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

// `auto` sigue la marca del gateway con el que se compiló el payload. El resto
// de carriles son explícitos (pruebas y ejecuciones locales).
const lane = requestedLane === 'auto'
  ? (String(target.gateway).includes(new URL(agenticGateway).hostname) ? 'agentic' : 'legacy')
  : requestedLane;

if (lane === 'agentic') {
  if (!matches(target.gateway, agenticGateway)
      || !agenticWeb.some(origin => matches(target.web, origin))
      || !matches(target.paidWelcome, 'https://agenticwellness.ai')) {
    rejectUpload('the Agentic release requires the production gateway, website and exact welcome-link origin');
  }
  console.log('Agentic Wellness TestFlight destination verified.');
  console.log('lane=agentic');
  process.exit(0);
}

if (lane !== 'legacy') rejectUpload('unknown release lane');

if (!matches(target.gateway, legacyGateway) ||
    !legacyWeb.some(origin => matches(target.web, origin)) || target.paidWelcome) {
  rejectUpload('the web payload does not target both legacy Copp Adresd origins');
}

console.log('Legacy TestFlight destination verified.');
console.log('lane=legacy');
