// Turns motion-sensor readings into plain instructions. No browser APIs here, so it can be tested in Node.
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;

// beta/gamma come from the deviceorientation event.
// down: degrees the back camera points below the horizon (90 = at the floor)
// roll: degrees the phone is turned clockwise from upright
// tx, ty: how far a flat phone leans sideways / lengthways, for the bubble
export function attitude(beta, gamma) {
  const b = rad(beta), g = rad(gamma);
  const x = -Math.cos(b) * Math.sin(g), y = Math.sin(b), z = Math.cos(b) * Math.cos(g);
  return { down: deg(Math.asin(Math.max(-1, Math.min(1, z)))), roll: -deg(Math.atan2(x, y)), tx: deg(Math.asin(x)), ty: deg(Math.asin(y)) };
}

export function lightProblem(light, mode) {
  if (!light) return null;
  if (light.mean < 38) return 'Too dark. Tap your subject';
  if (light.mean > 222) return 'Too bright. Lower the light';
  if (mode === 'people' && light.edge - light.middle > 55) return 'Light is behind them. Turn them';
  return null;
}

// Returns { text, ok }. ok is true only when a sensor confirms the phone is lined up.
export function advise({ att, guide, light, mode, front = false }) {
  const problem = lightProblem(light, mode);
  if (problem) return { text: problem, ok: false };
  if (!att) return { text: null, ok: false };
  const { roll } = att, down = front ? -att.down : att.down;
  if (guide.angle != null) {
    const diff = guide.angle - down;
    if (Math.abs(diff) > guide.tol) {
      if (guide.angle > 80) return { text: `Hold the phone flat, ${Math.round(Math.abs(diff))}° to go`, ok: false };
      return { text: `Point the camera ${diff > 0 ? 'down' : 'up'} ${Math.round(Math.abs(diff))}°`, ok: false };
    }
  }
  if (Math.abs(down) < 65 && Math.abs(roll) > 2.5) {
    const n = Math.round(Math.abs(roll));
    return { text: n > 45 ? 'Hold the phone upright' : `Turn the phone ${roll > 0 ? 'left' : 'right'} ${n}°`, ok: false };
  }
  return { text: guide.angle == null ? 'Phone is level' : 'Lined up', ok: true };
}

// Where the small yellow cross sits, in pixels from the centre. Move the phone towards it until the two crosses meet.
export function aimPoint(att, guide, front = false) {
  const cap = v => Math.max(-60, Math.min(60, v * 1.8)), down = front ? -att.down : att.down;
  if (Math.abs(att.down) >= 65 && !front) return { x: cap(-att.tx), y: cap(guide.angle != null && guide.angle < 80 ? guide.angle - down : att.ty), turn: 0 };
  return { x: 0, y: guide.angle == null ? 0 : cap(guide.angle - down), turn: Math.max(-45, Math.min(45, front ? att.roll : -att.roll)) };
}

// What the light readings look like after the live brightness setting (same maths as the shader).
export const brighten = (light, v = 0) => light && Object.fromEntries(Object.entries(light).map(([k, l]) => [k, Math.min(255, l * 2 ** (v * 1.3))]));
// Brightness setting that brings a tapped spot (0-255) to a middle tone. Goes half way, and never past 60%,
// so dark things stay dark and night still looks like night.
// phone: { now, ev } when the camera sets its own exposure, because the reading then already includes the current setting.
export function meterLight(luma, phone) {
  const stops = Math.log2(120 / Math.max(6, luma)) * .5;
  const v = phone ? phone.now + stops * 2.2 / phone.ev : stops / 1.3;
  return Math.max(-.6, Math.min(.6, v));
}
