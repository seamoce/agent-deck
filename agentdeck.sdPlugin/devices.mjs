// macOS device discovery. Audio devices use stable CoreAudio UIDs, not ambiguous names.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const exec = promisify(execFile);
const SWITCH = '/opt/homebrew/bin/SwitchAudioSource';
export const devices = { input: [], output: [], cameras: [], current: {}, error: null };
let lastCameras = 0;

export function parseAudioLines(text) {
  return text.trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

let refreshing;
export function refreshDevices() {
  if (!refreshing) refreshing = refresh().finally(() => { refreshing = null; });
  return refreshing;
}

async function refresh() {
  if (process.platform !== 'darwin') { devices.error = 'macOS only'; return; }
  try {
    const [all, input, output] = await Promise.all([
      exec(SWITCH, ['-a', '-f', 'json']), exec(SWITCH, ['-c', '-t', 'input', '-f', 'json']),
      exec(SWITCH, ['-c', '-t', 'output', '-f', 'json']),
    ]);
    const list = parseAudioLines(all.stdout);
    devices.input = list.filter((d) => d.type === 'input');
    devices.output = list.filter((d) => d.type === 'output');
    devices.current = { input: parseAudioLines(input.stdout)[0], output: parseAudioLines(output.stdout)[0] };
    devices.error = null;
  } catch (e) { devices.error = 'Audio unavailable'; console.error(`devices: ${e.message}`); }
  if (Date.now() - lastCameras > 30000) {
    lastCameras = Date.now();
    try {
      const { stdout } = await exec('/usr/sbin/system_profiler', ['SPCameraDataType', '-json'], { timeout: 15000 });
      devices.cameras = (JSON.parse(stdout).SPCameraDataType ?? []).map((c) => ({ name: c._name }));
    } catch (e) { console.error(`cameras: ${e.message}`); }
  }
}

export function findInterviewDevices(state, settings) {
  const inputs = state.input.filter((d) => d.uid === settings.inputUid);
  const outputs = state.output.filter((d) => settings.outputUid ? d.uid === settings.outputUid : d.name === settings.outputName);
  if (inputs.length !== 1 || outputs.length !== 1) throw new Error('Interview devices missing or ambiguous');
  return { input: inputs[0], output: outputs[0] };
}

export async function selectInterview(settings) {
  await refreshDevices();
  if (devices.error) throw new Error(devices.error);
  const chosen = findInterviewDevices(devices, settings);
  await exec(SWITCH, ['-t', 'input', '-u', chosen.input.uid]);
  await exec(SWITCH, ['-t', 'output', '-u', chosen.output.uid]);
  await refreshDevices();
  if (devices.current.input?.uid !== chosen.input.uid || devices.current.output?.uid !== chosen.output.uid) throw new Error('Interview selection could not be verified');
}

export async function selectDevice(type, index) {
  const device = devices[type]?.[index];
  if (!device || !['input', 'output'].includes(type)) throw new Error('Device unavailable');
  await exec(SWITCH, ['-t', type, '-u', device.uid]);
  await refreshDevices();
}
