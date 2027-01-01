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
  if (light.mean < 38) return 'Too dark. Move closer to a window or lamp';
  if (light.mean > 222) return 'Too bright. Move into softer light';
  if (mode === 'people' && light.edge - light.middle > 55) return 'Light is behind them. Turn them to face it';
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
  return { text: guide.angle == null ? 'Phone is level' : 'Lined up. Take it', ok: true };
}
