// Custom geometric / tactile low-poly SVG icon library for Vadi Kaçışı 2035
// Zero emojis — cohesive 24x24 angular vector language matching the game's 3D aesthetic.

const SVG_PATHS = {
  pause: `
    <rect x="6" y="4" width="4.5" height="16" rx="1" fill="currentColor"/>
    <rect x="13.5" y="4" width="4.5" height="16" rx="1" fill="currentColor"/>
  `,
  play: `
    <polygon points="7,4 20,12 7,20" fill="currentColor"/>
  `,
  camera3p: `
    <path d="M3 8.5L7.5 6H15.5L17 8.5H20.5L21.5 10.5V17.5L20 19H4L2.5 17.5V10.5L3 8.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <polygon points="12,10 15.5,12 15.5,15.5 12,17.5 8.5,15.5 8.5,12" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="12" cy="13.7" r="1.4" fill="currentColor"/>
  `,
  camera1p: `
    <polygon points="2.5,12 7,6.5 17,6.5 21.5,12 17,17.5 7,17.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="12,9 14.8,12 12,15 9.2,12" fill="currentColor"/>
  `,
  reputation: `
    <polygon points="12,2.5 15,8.5 21.5,9.4 16.7,14 17.9,20.5 12,17.3 6.1,20.5 7.3,14 2.5,9.4 9,8.5" fill="currentColor"/>
  `,
  car: `
    <path d="M2.5 13L4.2 8.2H11.5L13.5 11H21.2V16H19.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <path d="M2.5 13V16H4.8M9.2 16H15.2" stroke="currentColor" stroke-width="2"/>
    <line x1="13.2" y1="11" x2="13.2" y2="15.5" stroke="currentColor" stroke-width="1.6"/>
    <circle cx="7" cy="16.8" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="17.3" cy="16.8" r="2.2" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  foot: `
    <circle cx="13" cy="4.8" r="2.2" fill="currentColor"/>
    <path d="M12.2 8.2L9.2 13L12.8 14.8L11.5 20.5M13.5 9.5L17.2 11.8M9.2 13L6.2 18.8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="square" stroke-linejoin="miter"/>
  `,
  battery: `
    <polygon points="13.5,2.5 5.5,13 11.2,13 9.8,21.5 18.5,10.5 12.6,10.5" fill="currentColor"/>
  `,
  hull: `
    <polygon points="12,2.5 20,5.8 18.6,15 12,21.5 5.4,15 4,5.8" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <polygon points="12,6.5 16,8.4 15.1,13.8 12,17 8.9,13.8 8,8.4" fill="currentColor"/>
  `,
  health: `
    <polygon points="9.5,3.5 14.5,3.5 14.5,9.5 20.5,9.5 20.5,14.5 14.5,14.5 14.5,20.5 9.5,20.5 9.5,14.5 3.5,14.5 3.5,9.5 9.5,9.5" fill="currentColor"/>
  `,
  stamina: `
    <polyline points="4,16 10,8 13,13 17,7 20,16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="miter"/>
    <line x1="3" y1="19.5" x2="21" y2="19.5" stroke="currentColor" stroke-width="2"/>
  `,
  scrap: `
    <path d="M14.8 4.2L19.8 9.2L17 12L12 7L14.8 4.2Z" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M12.5 11.5L5.5 18.5L3.8 16.8L10.8 9.8" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <polygon points="15.8,14 20.2,18.4 18.4,20.2 14,15.8" fill="currentColor"/>
  `,
  medkit: `
    <rect x="3" y="7" width="18" height="13" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M8.5 7V4.5H15.5V7" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="11,10 13,10 13,12.5 15.5,12.5 15.5,14.5 13,14.5 13,17 11,17 11,14.5 8.5,14.5 8.5,12.5 11,12.5" fill="currentColor"/>
  `,
  sonic: `
    <circle cx="7.5" cy="12" r="2.6" fill="currentColor"/>
    <path d="M12.5 7.5L15.2 10.2V13.8L12.5 16.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <path d="M16.2 4.5L20.5 8.8V15.2L16.2 19.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
  `,
  shove: `
    <polygon points="4,12 11,5.5 11,9.5 20,9.5 20,14.5 11,14.5 11,18.5" fill="currentColor"/>
  `,
  doorExit: `
    <polyline points="11,4 4.5,4 4.5,20 11,20" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="9.5" y1="12" x2="19.5" y2="12" stroke="currentColor" stroke-width="2.1"/>
    <polyline points="15.5,7.8 19.8,12 15.5,16.2" fill="none" stroke="currentColor" stroke-width="2.1"/>
  `,
  doorEnter: `
    <polyline points="13,4 19.5,4 19.5,20 13,20" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="4.5" y1="12" x2="14.5" y2="12" stroke="currentColor" stroke-width="2.1"/>
    <polyline points="10.5,7.8 14.8,12 10.5,16.2" fill="none" stroke="currentColor" stroke-width="2.1"/>
  `,
  seat: `
    <circle cx="12" cy="7" r="3.2" fill="currentColor"/>
    <polygon points="6,20 7.8,12.5 16.2,12.5 18,20" fill="currentColor"/>
  `,
  soundOn: `
    <polygon points="3.5,9 8.5,9 14,4.5 14,19.5 8.5,15 3.5,15" fill="currentColor"/>
    <path d="M17.2 8.2L19.8 10.8V13.2L17.2 15.8" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  soundOff: `
    <polygon points="3.5,9 8.5,9 14,4.5 14,19.5 8.5,15 3.5,15" fill="currentColor"/>
    <line x1="16.5" y1="9" x2="21.5" y2="15" stroke="currentColor" stroke-width="2.2"/>
    <line x1="21.5" y1="9" x2="16.5" y2="15" stroke="currentColor" stroke-width="2.2"/>
  `,
  outpost: `
    <line x1="6" y1="21" x2="6" y2="3.5" stroke="currentColor" stroke-width="2.2"/>
    <polygon points="6,4 19.5,7.8 6,12.5" fill="currentColor"/>
  `,
  horde: `
    <polygon points="12,3 21.5,19.5 2.5,19.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="12" y1="9.2" x2="12" y2="14.2" stroke="currentColor" stroke-width="2.2"/>
    <rect x="10.9" y="16" width="2.2" height="2.2" fill="currentColor"/>
  `,
  restart: `
    <path d="M19.5 12A7.5 7.5 0 1 1 16.8 6.2" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <polygon points="19.5,3 19.5,9 13.5,9" fill="currentColor"/>
  `,
  // Survivor Role Emblems
  mechanic: `
    <path d="M14.5 3.5A5 5 0 0 0 9.6 9.8L4 15.4L8.6 20L14.2 14.4A5 5 0 0 0 20.5 9.5L17.4 11.4L14.6 8.6L16.5 5.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
  `,
  medic: `
    <polygon points="12,2.5 20.5,7.5 20.5,16.5 12,21.5 3.5,16.5 3.5,7.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="10.5,7.5 13.5,7.5 13.5,10.5 16.5,10.5 16.5,13.5 13.5,13.5 13.5,16.5 10.5,16.5 10.5,13.5 7.5,13.5 7.5,10.5 10.5,10.5" fill="currentColor"/>
  `,
  twins: `
    <polygon points="12,4 21,19.5 3,19.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <polygon points="12,11.5 15.8,19.5 8.2,19.5" fill="currentColor"/>
  `,
  scout: `
    <polygon points="12,2.5 21.5,12 12,21.5 2.5,12" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="12,6.5 14.6,12 12,17.5 9.4,12" fill="currentColor"/>
  `,
  engineer: `
    <polygon points="4,8 20,8 17.5,16 6.5,16" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="12" y1="8" x2="12" y2="16" stroke="currentColor" stroke-width="1.8"/>
    <line x1="12" y1="16" x2="12" y2="20.5" stroke="currentColor" stroke-width="2"/>
    <line x1="8" y1="20.5" x2="16" y2="20.5" stroke="currentColor" stroke-width="2"/>
  `,
  ranger: `
    <polygon points="12,3 18.5,12 15,12 19.5,18.5 4.5,18.5 9,12 5.5,12" fill="currentColor"/>
    <rect x="10.7" y="18.5" width="2.6" height="3" fill="currentColor"/>
  `,
  // Workshop / Lab Department Icons
  lab: `
    <path d="M9 3H15M10 3V9L4.5 18.8C4 19.6 4.6 20.5 5.6 20.5H18.4C19.4 20.5 20 19.6 19.5 18.8L14 9V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <polygon points="7.4,15 16.6,15 18.6,19 5.4,19" fill="currentColor"/>
  `,
  map: `
    <polygon points="3,6 9,3.5 15,6 21,3.5 21,18 15,20.5 9,18 3,20.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <line x1="9" y1="3.5" x2="9" y2="18" stroke="currentColor" stroke-width="1.8"/>
    <line x1="15" y1="6" x2="15" y2="20.5" stroke="currentColor" stroke-width="1.8"/>
  `,
  zombie: `
    <rect x="5" y="4" width="14" height="13" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="7.8" y="8" width="2.8" height="2.8" fill="currentColor"/>
    <rect x="13.4" y="7.5" width="3.2" height="3.2" fill="currentColor"/>
    <rect x="9" y="13" width="6" height="2.2" fill="currentColor"/>
    <line x1="8" y1="17" x2="8" y2="20.5" stroke="currentColor" stroke-width="2"/>
    <line x1="16" y1="17" x2="16" y2="20.5" stroke="currentColor" stroke-width="2"/>
  `,
  audio: `
    <line x1="4" y1="10" x2="4" y2="14" stroke="currentColor" stroke-width="2.2"/>
    <line x1="8" y1="6" x2="8" y2="18" stroke="currentColor" stroke-width="2.2"/>
    <line x1="12" y1="3.5" x2="12" y2="20.5" stroke="currentColor" stroke-width="2.2"/>
    <line x1="16" y1="7" x2="16" y2="17" stroke="currentColor" stroke-width="2.2"/>
    <line x1="20" y1="10" x2="20" y2="14" stroke="currentColor" stroke-width="2.2"/>
  `,
  sliders: `
    <line x1="4" y1="6" x2="20" y2="6" stroke="currentColor" stroke-width="2"/>
    <rect x="7" y="3.5" width="3.5" height="5" fill="currentColor"/>
    <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="2"/>
    <rect x="14" y="9.5" width="3.5" height="5" fill="currentColor"/>
    <line x1="4" y1="18" x2="20" y2="18" stroke="currentColor" stroke-width="2"/>
    <rect x="9" y="15.5" width="3.5" height="5" fill="currentColor"/>
  `,
  copy: `
    <rect x="8.5" y="7.5" width="11.5" height="13" fill="none" stroke="currentColor" stroke-width="2"/>
    <polyline points="5.5,16 4,16 4,3.5 15.5,3.5 15.5,5" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  back: `
    <polyline points="11,5 4.5,12 11,19" fill="none" stroke="currentColor" stroke-width="2.2"/>
    <line x1="5" y1="12" x2="20" y2="12" stroke="currentColor" stroke-width="2.2"/>
  `,
  trash: `
    <line x1="4" y1="6.5" x2="20" y2="6.5" stroke="currentColor" stroke-width="2"/>
    <path d="M9 6.5V4H15V6.5M6.5 6.5L7.5 20H16.5L17.5 6.5" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  plus: `
    <line x1="12" y1="4.5" x2="12" y2="19.5" stroke="currentColor" stroke-width="2.4"/>
    <line x1="4.5" y1="12" x2="19.5" y2="12" stroke="currentColor" stroke-width="2.4"/>
  `,
  target: `
    <circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
    <line x1="12" y1="2" x2="12" y2="5.5" stroke="currentColor" stroke-width="2"/>
    <line x1="12" y1="18.5" x2="12" y2="22" stroke="currentColor" stroke-width="2"/>
    <line x1="2" y1="12" x2="5.5" y2="12" stroke="currentColor" stroke-width="2"/>
    <line x1="18.5" y1="12" x2="22" y2="12" stroke="currentColor" stroke-width="2"/>
  `,
  orbit: `
    <ellipse cx="12" cy="12" rx="9" ry="4.5" fill="none" stroke="currentColor" stroke-width="1.9" transform="rotate(-24 12 12)"/>
    <circle cx="12" cy="12" r="2.6" fill="currentColor"/>
  `,
  grid: `
    <rect x="3.5" y="3.5" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="9.2" y1="3.5" x2="9.2" y2="20.5" stroke="currentColor" stroke-width="1.6"/>
    <line x1="14.8" y1="3.5" x2="14.8" y2="20.5" stroke="currentColor" stroke-width="1.6"/>
    <line x1="3.5" y1="9.2" x2="20.5" y2="9.2" stroke="currentColor" stroke-width="1.6"/>
    <line x1="3.5" y1="14.8" x2="20.5" y2="14.8" stroke="currentColor" stroke-width="1.6"/>
  `,
  sun: `
    <circle cx="12" cy="12" r="4.2" fill="currentColor"/>
    <line x1="12" y1="2.5" x2="12" y2="5.5" stroke="currentColor" stroke-width="2"/>
    <line x1="12" y1="18.5" x2="12" y2="21.5" stroke="currentColor" stroke-width="2"/>
    <line x1="2.5" y1="12" x2="5.5" y2="12" stroke="currentColor" stroke-width="2"/>
    <line x1="18.5" y1="12" x2="21.5" y2="12" stroke="currentColor" stroke-width="2"/>
    <line x1="5.2" y1="5.2" x2="7.4" y2="7.4" stroke="currentColor" stroke-width="2"/>
    <line x1="16.6" y1="16.6" x2="18.8" y2="18.8" stroke="currentColor" stroke-width="2"/>
    <line x1="18.8" y1="5.2" x2="16.6" y2="7.4" stroke="currentColor" stroke-width="2"/>
    <line x1="7.4" y1="16.6" x2="5.2" y2="18.8" stroke="currentColor" stroke-width="2"/>
  `,
  loop: `
    <polyline points="17,3.5 20.5,7 17,10.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M20 7H8.5C5.8 7 4 8.8 4 11.5V12" fill="none" stroke="currentColor" stroke-width="2"/>
    <polyline points="7,20.5 3.5,17 7,13.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M4 17H15.5C18.2 17 20 15.2 20 12.5V12" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  stop: `
    <rect x="6" y="6" width="12" height="12" fill="currentColor"/>
  `,
  garage: `
    <polygon points="3,10 12,3.5 21,10 21,20 17,20 17,12 7,12 7,20 3,20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <rect x="9" y="14.5" width="6" height="2" fill="currentColor"/>
    <rect x="9" y="18" width="6" height="2" fill="currentColor"/>
  `,
  nitro: `
    <polygon points="13,2 4,13 11,13 9,22 20,10 13,10" fill="currentColor"/>
  `,
  combo: `
    <polygon points="12,2 14.8,8.2 21.5,9 16.5,13.6 17.8,20.5 12,17 6.2,20.5 7.5,13.6 2.5,9 9.2,8.2" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="12,6.5 14.2,11.5 12,15.5 9.8,11.5" fill="currentColor"/>
  `,
  plow: `
    <polygon points="3,16 7,7 17,7 21,16 14,19 10,19" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="7.5" y1="9" x2="10.5" y2="17" stroke="currentColor" stroke-width="2"/>
    <line x1="13" y1="9" x2="16" y2="17" stroke="currentColor" stroke-width="2"/>
  `,
  wheel: `
    <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/>
    <circle cx="12" cy="12" r="3" fill="currentColor"/>
    <line x1="12" y1="2.5" x2="12" y2="5" stroke="currentColor" stroke-width="2"/>
    <line x1="12" y1="19" x2="12" y2="21.5" stroke="currentColor" stroke-width="2"/>
    <line x1="2.5" y1="12" x2="5" y2="12" stroke="currentColor" stroke-width="2"/>
    <line x1="19" y1="12" x2="21.5" y2="12" stroke="currentColor" stroke-width="2"/>
  `,
  armor: `
    <polygon points="12,2.5 20,6 18.5,15.5 12,21.5 5.5,15.5 4,6" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="7" y1="10" x2="17" y2="10" stroke="currentColor" stroke-width="2"/>
    <line x1="8" y1="14" x2="16" y2="14" stroke="currentColor" stroke-width="2"/>
  `,
  fuelRack: `
    <rect x="4" y="6" width="7" height="12" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="13" y="6" width="7" height="12" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="5.5" y1="10" x2="9.5" y2="14" stroke="currentColor" stroke-width="1.8"/>
    <line x1="14.5" y1="10" x2="18.5" y2="14" stroke="currentColor" stroke-width="1.8"/>
  `,
  exhaust: `
    <path d="M5 17L9 7H12L8 17H5Z" fill="currentColor"/>
    <path d="M12 17L16 7H19L15 17H12Z" fill="currentColor"/>
    <line x1="4" y1="20" x2="20" y2="20" stroke="currentColor" stroke-width="2"/>
  `,
  centerView: `
    <circle cx="12" cy="12" r="3" fill="currentColor"/>
    <path d="M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  lightbar: `
    <rect x="3" y="9" width="18" height="6" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="7" cy="12" r="1.4" fill="currentColor"/>
    <circle cx="12" cy="12" r="1.4" fill="currentColor"/>
    <circle cx="17" cy="12" r="1.4" fill="currentColor"/>
    <line x1="6" y1="6" x2="5" y2="3.5" stroke="currentColor" stroke-width="1.8"/>
    <line x1="12" y1="6" x2="12" y2="3" stroke="currentColor" stroke-width="1.8"/>
    <line x1="18" y1="6" x2="19" y2="3.5" stroke="currentColor" stroke-width="1.8"/>
  `,
  beacon: `
    <rect x="4" y="13" width="16" height="5" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="5.5" y="9" width="5.5" height="4" fill="currentColor"/>
    <rect x="13" y="9" width="5.5" height="4" fill="currentColor"/>
    <line x1="8" y1="4.5" x2="8" y2="6.5" stroke="currentColor" stroke-width="2"/>
    <line x1="16" y1="4.5" x2="16" y2="6.5" stroke="currentColor" stroke-width="2"/>
  `,
  cage: `
    <polygon points="4,18 6,6 18,6 20,18" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="6" y1="12" x2="18" y2="12" stroke="currentColor" stroke-width="1.8"/>
    <line x1="12" y1="6" x2="12" y2="18" stroke="currentColor" stroke-width="1.8"/>
  `,
  winch: `
    <rect x="4" y="7" width="16" height="9" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="8" y1="7" x2="8" y2="16" stroke="currentColor" stroke-width="1.8"/>
    <line x1="16" y1="7" x2="16" y2="16" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="12" cy="18.5" r="2" fill="currentColor"/>
  `,
  wrench: `
    <path d="M14.5 3.5A5 5 0 0 0 9.6 9.8L4 15.4L8.6 20L14.2 14.4A5 5 0 0 0 20.5 9.5L17.4 11.4L14.6 8.6L16.5 5.5Z" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  flip: `
    <path d="M4 13A8 8 0 1 1 19 16" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <polygon points="20,11 20,18 13,17" fill="currentColor"/>
  `,
  horn: `
    <polygon points="3,10 8,10 15,5.5 15,18.5 8,14 3,14" fill="currentColor"/>
    <path d="M18 8.5C19.5 10.2 19.5 13.8 18 15.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <path d="M20.5 6C22.8 9.2 22.8 14.8 20.5 18" fill="none" stroke="currentColor" stroke-width="2"/>
  `,
  taunt: `
    <polygon points="3,10 8,10 14,5.5 14,18.5 8,14 3,14" fill="currentColor"/>
    <path d="M17 8.5L20 11.2V12.8L17 15.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="18.5" y1="5.5" x2="21.5" y2="7" stroke="currentColor" stroke-width="2"/>
    <line x1="18.5" y1="18.5" x2="21.5" y2="17" stroke="currentColor" stroke-width="2"/>
  `,
  bottle: `
    <rect x="9.8" y="3" width="4.4" height="3.2" fill="currentColor"/>
    <path d="M9.8 6.5L7.5 10.2V20.5H16.5V10.2L14.2 6.5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <line x1="8" y1="14.5" x2="16" y2="14.5" stroke="currentColor" stroke-width="1.8"/>
  `,
  fire: `
    <polygon points="12,2.5 17.5,10 15.2,10.5 19,16.5 15,21 9,21 5,16.5 8.8,10.5 6.5,10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <polygon points="12,11.5 15,16.5 12,20 9,16.5" fill="currentColor"/>
  `,
  stealth: `
    <path d="M3 12C5.5 7.5 8.8 5.5 12 5.5C15.2 5.5 18.5 7.5 21 12C18.5 16.5 15.2 18.5 12 18.5C8.8 18.5 5.5 16.5 3 12Z" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="12" r="2.2" fill="currentColor"/>
    <line x1="4" y1="4" x2="20" y2="20" stroke="currentColor" stroke-width="2.1"/>
  `,
  dash: `
    <polygon points="14,4 21,12 14,20 14,15 7,15 7,9 14,9" fill="currentColor"/>
    <line x1="2.5" y1="9.5" x2="5" y2="9.5" stroke="currentColor" stroke-width="2"/>
    <line x1="2" y1="14.5" x2="5" y2="14.5" stroke="currentColor" stroke-width="2"/>
  `,
  drift: `
    <path d="M4 19C6 14 9 12 14 11L18 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>
    <path d="M8 20C10 16 12.5 14.5 17 13.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-dasharray="2.5 2"/>
    <polygon points="15.5,5.5 21.5,7.5 18.5,13" fill="currentColor"/>
  `,
  wiper: `
    <path d="M3.5 15.5A10 10 0 0 1 20.5 15.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="12" y1="18.5" x2="17.5" y2="8.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/>
    <circle cx="12" cy="18.5" r="2" fill="currentColor"/>
  `,
  lock: `
    <rect x="5" y="10.5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M8 10.5V7.5A4 4 0 0 1 16 7.5V10.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="15.5" r="1.5" fill="currentColor"/>
  `,
  unlock: `
    <rect x="5" y="10.5" width="14" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M8 10.5V7.5A4 4 0 0 1 15.6 6" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle cx="12" cy="15.5" r="1.5" fill="currentColor"/>
  `,
  check: `
    <polyline points="4.5,12.5 9.5,17.5 19.5,6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"/>
  `,
  extract: `
    <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <polygon points="12,5.5 16.5,11 13.5,11 13.5,17.5 10.5,17.5 10.5,11 7.5,11" fill="currentColor"/>
  `,
  trader: `
    <path d="M3 9L5 4H19L21 9H3Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <path d="M5 9V20H19V9" fill="none" stroke="currentColor" stroke-width="2"/>
    <rect x="9" y="13" width="6" height="7" fill="currentColor"/>
  `,
  parts: `
    <circle cx="12" cy="12" r="3.4" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <polygon points="10.2,2.5 13.8,2.5 14.4,5.4 17,6.6 19.5,5 21.5,7.4 19.6,9.8 20.2,12 19.6,14.2 21.5,16.6 19.5,19 17,17.4 14.4,18.6 13.8,21.5 10.2,21.5 9.6,18.6 7,17.4 4.5,19 2.5,16.6 4.4,14.2 3.8,12 4.4,9.8 2.5,7.4 4.5,5 7,6.6 9.6,5.4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="miter"/>
  `,
  chat: `
    <polygon points="3,4.5 21,4.5 21,16.5 11,16.5 6,20.5 6,16.5 3,16.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <line x1="7.5" y1="9" x2="16.5" y2="9" stroke="currentColor" stroke-width="2"/>
    <line x1="7.5" y1="12.5" x2="13.5" y2="12.5" stroke="currentColor" stroke-width="2"/>
  `,
  chef: `
    <path d="M6 12C4.5 11.5 4 9.5 5 8C6 6.5 8 6.5 9 7C9.8 5 11 4.2 12 4.2C13 4.2 14.2 5 15 7C16 6.5 18 6.5 19 8C20 9.5 19.5 11.5 18 12V19H6V12Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <line x1="6" y1="15.5" x2="18" y2="15.5" stroke="currentColor" stroke-width="1.8"/>
  `,
  firefighter: `
    <path d="M4 15C4 9.5 7.5 5.5 12 5.5C16.5 5.5 20 9.5 20 15H22V17.5H2V15H4Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <polygon points="12,8.2 14.5,12.5 9.5,12.5" fill="currentColor"/>
  `,
  dog: `
    <polygon points="4,13 8,9 16,9 20,13 18,19 6,19" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter"/>
    <polygon points="4,13 6,5 9.5,9" fill="currentColor"/>
    <polygon points="20,13 18,5 14.5,9" fill="currentColor"/>
    <circle cx="9.5" cy="13.5" r="1.2" fill="currentColor"/>
    <circle cx="14.5" cy="13.5" r="1.2" fill="currentColor"/>
    <polygon points="10.5,16 13.5,16 12,17.8" fill="currentColor"/>
  `,
  bat: `
    <line x1="4.5" y1="19.5" x2="18.5" y2="5.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="square"/>
    <line x1="13" y1="7" x2="11" y2="5" stroke="currentColor" stroke-width="2"/>
    <line x1="17" y1="11" x2="19" y2="13" stroke="currentColor" stroke-width="2"/>
    <line x1="15.5" y1="4.5" x2="17.5" y2="2.5" stroke="currentColor" stroke-width="2"/>
  `,
  extinguisher: `
    <rect x="8" y="8" width="8" height="12.5" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M12 8V5H16.5M12 5L8 4" fill="none" stroke="currentColor" stroke-width="2"/>
    <line x1="10" y1="13" x2="14" y2="13" stroke="currentColor" stroke-width="2"/>
  `,
  checkpoint: `
    <line x1="4" y1="20" x2="4" y2="6" stroke="currentColor" stroke-width="2.2"/>
    <line x1="20" y1="20" x2="20" y2="6" stroke="currentColor" stroke-width="2.2"/>
    <rect x="4" y="9" width="16" height="4" fill="currentColor"/>
  `,
  warning: `
    <polygon points="12,3 21.5,19.5 2.5,19.5" fill="none" stroke="currentColor" stroke-width="2.1"/>
    <line x1="12" y1="9" x2="12" y2="14.2" stroke="currentColor" stroke-width="2.2"/>
    <rect x="10.9" y="16" width="2.2" height="2.2" fill="currentColor"/>
  `,
};

export function icon(name, size = 18, className = '') {
  const body = SVG_PATHS[name] || SVG_PATHS.reputation;
  return `<svg class="ui-ico ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
