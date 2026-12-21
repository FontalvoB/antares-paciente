// Verifica el destino del build. `auto` lo deduce del manifiesto para que un
// push a `dev` publique sin depender de una casilla manual en el workflow.
import { readFileSync } from 'node:fs';

const agenticBundle = 'ai.agenticwellness.app';
const agenticGateway = 'https://erp.agenticwellness.ai';
const devGateway = 'https://erp-dev.agenticwellness.ai';
const agenticWeb = ['https://agenticwellness.ai', 'https://www.agenticwellness.ai'];
const matches = (value, origin) => value === origin || value === origin + '/';
// `agentic` = producción (main, el que se envía a revisión). `agentic-dev` = builds de
// TestFlight desde `dev`, contra el stack aislado erp-dev; nunca se envían a revisión.
const lanes = new Set(['auto', 'agentic', 'agentic-dev']);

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

const gateway = requestedLane === 'agentic-dev' ? devGateway : agenticGateway;
if (!matches(target.gateway, gateway)
    || !agenticWeb.some(origin => matches(target.web, origin))
    || !matches(target.paidWelcome, 'https://agenticwellness.ai')) {
  rejectUpload(requestedLane === 'agentic-dev'
    ? 'the Agentic dev build requires the erp-dev gateway, the production website and exact welcome-link origin'
    : 'the Agentic release requires the production gateway, website and exact welcome-link origin');
}

console.log('Agentic Wellness AI TestFlight destination verified.');
console.log(requestedLane === 'agentic-dev' ? 'lane=agentic-dev' : 'lane=agentic');
