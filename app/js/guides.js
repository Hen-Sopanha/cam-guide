// Every shooting guide lives here. To add one, copy an entry and change it.
// ratio: '3:4' (drawn on 300x400), '4:3' (400x300) or '1:1' (300x300)
// angle: how far the camera should point down, in degrees. 0 = straight ahead, 90 = at the floor.

export const SIZES = { '3:4': [300, 400], '4:3': [400, 300], '1:1': [300, 300] };

/* ---------- drawing helpers ---------- */
let uid = 0;
const line = d => `<path d="${d}"/>`;
const dash = d => `<path class="dash" d="${d}"/>`;
const circle = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`;
const ellipse = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"/>`;
const label = (x, y, t, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${t}</text>`;

// Draws a clean outline around overlapping body parts.
// parts: ['l', width, 'x,y x,y ...'] is a limb, ['e', x, y, rx, ry] is an ellipse, ['p', round, points] is a filled shape
function figure(parts, thick) {
  const id = `fig${++uid}`;
  const shapes = grow => parts.map(p => {
    if (p[0] === 'e') return `<ellipse cx="${p[1]}" cy="${p[2]}" rx="${p[3] + grow}" ry="${p[4] + grow}" stroke="none"/>`;
    if (p[0] === 'p') return `<polygon points="${p[2]}" stroke-width="${p[1] + grow * 2}"/>`;
    return `<polyline points="${p[2]}" fill="none" stroke-width="${p[1] + grow * 2}"/>`;
  }).join('');
  const g = (c, grow) => `<g fill="${c}" stroke="${c}" stroke-linecap="round" stroke-linejoin="round">${shapes(grow)}</g>`;
  return `<mask id="${id}" maskUnits="userSpaceOnUse" x="-20" y="-20" width="460" height="460">${g('#fff', thick)}${g('#1c1c1c', 0)}</mask>
    <rect x="-20" y="-20" width="460" height="460" fill="currentColor" stroke="none" mask="url(#${id})"/>`;
}

const standing = (x, y, s, flip = 1) => {
  const P = pts => pts.map(([a, b]) => `${x + a * s * flip},${y + b * s}`).join(' ');
  return [
    ['e', x, y, 17 * s, 21 * s],
    ['l', 13 * s, P([[0, 18], [0, 36]])],
    ['p', 14 * s, P([[-23, 42], [23, 42], [18, 78], [20, 122], [-20, 122], [-18, 78]])],
    ['l', 13 * s, P([[-25, 45], [-37, 84], [-30, 122]])],
    ['l', 13 * s, P([[25, 45], [44, 80], [24, 108]])],
    ['l', 20 * s, P([[-12, 124], [-14, 186], [-12, 246]])],
    ['l', 20 * s, P([[12, 124], [20, 186], [26, 246]])],
    ['l', 12 * s, P([[-12, 254], [-22, 259]])],
    ['l', 12 * s, P([[26, 254], [38, 258]])],
  ];
};

/* ---------- the guides ---------- */
export const GUIDES = [
  // Food
  {
    id: 'above', mode: 'food', name: 'From above', ratio: '3:4', angle: 90, tol: 6,
    key: 'Main plate in the middle, small things in the corners.',
    tips: ['Stand over the table and hold the phone flat, like a tray.',
      'Put the main plate in the big circle. Let the glass and cutlery sit near the edges.',
      'Turn off the light right above you, or step aside so your shadow falls off the food.'],
    draw: () => circle(150, 210, 92) + circle(150, 210, 64) + circle(246, 76, 34) + circle(246, 76, 27) +
      line('M28 140v56M20 140v24q0 12 8 12t8-12v-24M28 196v92') + line('M276 196q-14 30-4 52h4zM276 248v40') +
      line('M22 42l74-16 14 62-74 16z') + label(150, 256, 'Main plate') + label(246, 126, 'Drink') + label(66, 124, 'Napkin'),
  },
  {
    id: 'seat', mode: 'food', name: 'Seat view', ratio: '3:4', angle: 42, tol: 8,
    key: 'Plate low in the frame, drink behind it.',
    tips: ['Stay seated and point the phone down about halfway.',
      'Put the plate in the lower oval. Place a drink or side dish behind it for depth.',
      'Sit so window light comes from the side, not from behind you.'],
    draw: () => ellipse(140, 272, 112, 64) + ellipse(140, 266, 78, 42) + line('M214 118v72q0 14 28 14t28-14v-72') + ellipse(242, 118, 28, 11) +
      ellipse(82, 140, 50, 24) + line('M32 140q4 38 50 38t50-38') + label(140, 272, 'Main dish') + label(242, 96, 'Drink') + label(82, 106, 'Side dish'),
  },
  {
    id: 'eye', mode: 'food', name: 'Table level', ratio: '3:4', angle: 2, tol: 6,
    key: 'For tall food: burgers, cakes, drinks.',
    tips: ['Rest the bottom of the phone on the table, or nearly.',
      'Line the table edge up with the lower line and stack the food up through the centre.',
      'Use 2x zoom and step back a little so the food keeps its real shape.'],
    draw: () => dash('M0 306H300') + line('M76 200q0-76 74-76t74 76z') + line('M70 214q20 16 40 0t40 0 40 0 40 0') + line('M74 232h152v18H74z') +
      line('M78 262h144v10q0 18-18 18H96q-18 0-18-18z') + ellipse(150, 306, 112, 14) + label(150, 176, 'Tall food') + label(286, 342, 'Table edge', 'end'),
  },
  {
    id: 'close', mode: 'food', name: 'Close up', ratio: '1:1', angle: 35, tol: 9,
    key: 'Fill the frame and let the plate run off the edge.',
    tips: ['Move in until the plate goes past the right side of the frame.',
      'Put the best bite on the cross and tap your phone steady on something.',
      'If it looks blurry you are too close. Step back and use 2x zoom.'],
    draw: () => ellipse(206, 196, 178, 126) + ellipse(206, 190, 128, 86) + line('M100 88v24M88 100h24') + circle(100, 100, 24) + label(100, 62, 'Best bite'),
  },
  // People
  {
    id: 'half', mode: 'people', name: 'Half body', ratio: '3:4', angle: 0, tol: 6,
    key: 'Eyes on the upper line, a little space above the hair.',
    tips: ['Hold the phone at their eye height, not yours.',
      'Put their eyes on the upper dashed line and cut the frame at the waist.',
      'Ask them to turn one shoulder towards you and look just past the camera.'],
    draw: t => dash('M0 128H300') + figure([['e', 150, 128, 37, 47], ['l', 30, '150,165 150,205'],
      ['p', 34, '96,226 204,226 192,330 196,430 104,430 108,330'], ['l', 32, '90,232 62,330 92,430'], ['l', 32, '210,232 244,322 196,372']], t) + label(292, 120, 'Eyes', 'end'),
  },
  {
    id: 'full', mode: 'people', name: 'Full body', ratio: '3:4', angle: -2, tol: 6,
    key: 'Feet near the bottom edge. Hold the phone at their waist.',
    tips: ['Crouch until the phone is level with their waist. This keeps legs long.',
      'Leave a thin strip of ground under the feet and clear space above the head.',
      'Ask them to put weight on one leg and bend the other.'],
    draw: t => figure(standing(150, 76, 1.12), t) + dash('M0 376H300') + label(8, 392, 'Feet here', 'start'),
  },
  {
    id: 'walk', mode: 'people', name: 'Walking', ratio: '3:4', angle: 0, tol: 6,
    key: 'Leave empty space in front of them to walk into.',
    tips: ['Stand side-on or ahead of them and keep the phone still.',
      'Start them outside the outline and shoot as they step into it.',
      'Ask for slow, slightly long steps and eyes on where they are going.'],
    draw: t => figure([['e', 104, 104, 16, 20], ['l', 12, '102,122 100,140'], ['p', 20, '92,146 108,146 110,222 92,222'],
      ['l', 12, '100,148 76,186 62,216'], ['l', 12, '102,148 128,184 150,200'], ['l', 19, '100,226 130,286 132,344'],
      ['l', 19, '98,226 84,290 50,330'], ['l', 11, '132,352 148,354'], ['l', 11, '46,336 52,348']], t) +
      line('M186 218h70M240 204l16 14-16 14') + label(222, 190, 'Space to walk'),
  },
  {
    id: 'sit', mode: 'people', name: 'Sitting', ratio: '3:4', angle: 0, tol: 7,
    key: 'Get down to their height. Knees point to one side.',
    tips: ['Kneel or sit so the phone is level with their chest.',
      'Turn their knees towards the empty side of the frame.',
      'Ask them to sit on the front edge of the seat and lean forward slightly.'],
    draw: t => dash('M30 276H150V376') + figure([['e', 122, 112, 19, 23], ['l', 14, '120,132 116,154'], ['p', 26, '104,164 126,164 122,252 100,252'],
      ['l', 23, '106,258 190,254 196,338'], ['l', 23, '110,262 172,268 166,344'], ['l', 14, '114,166 138,210 178,238'],
      ['l', 13, '198,348 216,352'], ['l', 13, '166,354 184,358']], t) + label(64, 300, 'Seat'),
  },
  {
    id: 'pair', mode: 'people', name: 'Two people', ratio: '3:4', angle: 0, tol: 6,
    key: 'Heads close together, no gap between the bodies.',
    tips: ['Bring them closer than feels normal. Shoulders should overlap.',
      'Keep heads at slightly different heights and the pair in the centre.',
      'Ask them to look at each other, and keep shooting when they laugh.'],
    draw: t => figure([['e', 112, 128, 27, 34], ['l', 22, '112,156 110,184'], ['p', 28, '74,204 146,204 142,430 76,430'], ['l', 24, '68,210 46,300 66,380']], t) +
      figure([['e', 186, 146, 26, 33], ['l', 21, '186,174 190,202'], ['p', 26, '160,220 224,220 222,430 162,430'], ['l', 23, '230,226 254,310 232,384']], t),
  },
  // Scenery
  {
    id: 'sky', mode: 'scenery', name: 'Big sky', ratio: '4:3', angle: -8, tol: 7,
    key: 'Good sky? Keep the horizon on the lower line.',
    tips: ['Put the horizon on the lower line so the sky fills two thirds.',
      'Place the sun or the best cloud near one of the upper corners of the grid.',
      'If the sky turns white, lower the brightness in the editor or wait for softer light.'],
    draw: () => dash('M0 200H400') + line('M0 200l62-34 44 20 66-44 72 52 44-22 112 28') + circle(284, 92, 26) + label(284, 136, 'Sun or cloud') + label(8, 222, 'Horizon', 'start'),
  },
  {
    id: 'road', mode: 'scenery', name: 'Leading line', ratio: '3:4', angle: 4, tol: 7,
    key: 'Use a road, river or fence to pull the eye in.',
    tips: ['Find a line that runs away from you: a path, a wall, a shoreline.',
      'Start it at the bottom corners and let it end at the small circle.',
      'Crouch down. A lower phone makes the line feel longer.'],
    draw: () => dash('M0 150H300') + line('M10 400Q90 270 186 152M290 400Q240 270 200 152') + dash('M150 400Q160 270 193 156') + circle(193, 130, 20) + label(193, 98, 'Ends here'),
  },
  {
    id: 'frame', mode: 'scenery', name: 'Framed', ratio: '3:4', angle: 0, tol: 7,
    key: 'Shoot through a doorway, a window or branches.',
    tips: ['Stand back from a door, arch or gap in the trees until you see its edges.',
      'Keep the dark edges outside the arch and your view inside it.',
      'Keep the arch even on both sides, and the view will look calm.'],
    draw: () => line('M46 400V170Q46 46 150 46T254 170V400') + dash('M46 262H254') + line('M46 262l46-38 38 24 46-50 78 64') + label(150, 190, 'Your view') + label(150, 30, 'Door, arch or branches'),
  },
  {
    id: 'scale', mode: 'scenery', name: 'Tiny person', ratio: '4:3', angle: 0, tol: 7,
    key: 'A tiny person makes a big place look bigger.',
    tips: ['Send someone far into the scene, until they fit the small outline.',
      'Keep them on the left or right third, looking into the view.',
      'Bright clothes help. Red or yellow stands out best.'],
    draw: t => line('M0 212l92-112 56 62 78-116 106 142 68-34') + dash('M0 236H400') + figure(standing(133, 186, .3), t * .7) + label(133, 288, 'Person here'),
  },
  {
    id: 'mirror', mode: 'scenery', name: 'Reflection', ratio: '3:4', angle: 2, tol: 6,
    key: 'Water line across the exact middle.',
    tips: ['Get the phone as close to the water as you safely can.',
      'Put the water line on the middle line so both halves match.',
      'Early morning has the least wind, so the water stays flat.'],
    draw: () => dash('M0 200H300') + line('M0 200l58-62 40 34 64-92 66 92 72 28') + `<g opacity=".55">${line('M0 200l58 62 40-34 64 92 66-92 72-28')}</g>` + label(8, 192, 'Water line', 'start'),
  },
];

const FREE = { ratio: '3:4', angle: null, free: true };
export const EXTRA = {
  none: { ...FREE, id: 'none', name: 'No guide', key: '', tips: ['Tap the part of the picture that matters most to set the light for it.', 'Keep the two small crosses together to hold the phone level.', 'Check the corners for clutter before you shoot.'],
    draw: () => line('M110 160l80 80M190 160l-80 80') },
  grid: { ...FREE, id: 'grid', name: 'Grid only', key: 'Put your subject where two lines cross.',
    tips: ['Put your subject where two lines cross, not in the dead centre.', 'Keep the horizon along one of the lines.', 'Check the corners for clutter before you shoot.'],
    draw: () => line('M100 0V400M200 0V400M0 133H300M0 267H300') },
  ghost: { ...FREE, id: 'ghost', name: 'Copy a photo', key: 'Match your shot to the faded photo.',
    tips: ['Pick a photo you like. It shows faintly over the camera.', 'Move until the big shapes line up.', 'Drag or pinch the faded photo to fit your scene.'],
    draw: () => line('M60 90h180v220H60zM60 270l60-64 46 46 30-28 44 46') + circle(196, 144, 18) },
};

export const guidesFor = mode => [...GUIDES.filter(g => g.mode === mode), EXTRA.grid, EXTRA.ghost, EXTRA.none];

export function guideSVG(g, { thumb = false } = {}) {
  const [w, h] = SIZES[g.ratio];
  return `<svg class="guide-art${thumb ? ' thumb' : ''}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${g.draw(thumb ? 7 : 2)}</svg>`;
}
