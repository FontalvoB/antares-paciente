// Verifica el destino del build. `auto` lo deduce del manifiesto para que un
// push a `dev` publique sin depender de una casilla manual en el workflow.
import { readFileSync } from 'node:fs';

const agenticBundle = 'ai.agenticwellness.app';
const agenticGateway = 'https://erp.agenticwellness.ai';
const agenticWeb = ['https://agenticwellness.ai', 'https://www.agenticwellness.ai'];
const matches = (value, origin) => value === origin || value === origin + '/';
const lanes = new Set(['auto', 'agentic']);

function rejectUpload(reason) {
  console.error('TestFlight upload blocked: ' + reason);
  process.exit(1);
}

const [, , manifestPath, bundleIdentifier, requestedLane = 'agentic'] = process.argv;
if (!lanes.has(requestedLane)) {
  rejectUpload('unknown release lane');
}
if (bundleIdentifier !== agenticBundle) {
  rejectUpload('the bundle identifier does not match the Agentic Wellness AI iOS app record');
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

if (!matches(target.gateway, agenticGateway)
    || !agenticWeb.some(origin => matches(target.web, origin))
    || !matches(target.paidWelcome, 'https://agenticwellness.ai')) {
  rejectUpload('the Agentic release requires the production gateway, website and exact welcome-link origin');
}

console.log('Agentic Wellness AI TestFlight destination verified.');
console.log('lane=agentic');
