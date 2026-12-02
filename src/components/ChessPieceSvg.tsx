import React, { useId } from 'react';
import type { Color, PieceGlyph } from '../engine/types';
import type { PieceStyleId } from '../utils/themes';

interface Props {
  glyph: PieceGlyph;
  color: Color;
  styleId: PieceStyleId;
  code?: string;
  className?: string;
}

// 16x16 authentic 8-bit pixel-art sprites
// Legend: '#' = dark/light outline, '@' = primary body fill, '+' = highlight pixel
const PIXEL_SPRITES: Record<string, string[]> = {
  king: [
    '......####......',
    '......#++#......',
    '....###@@###....',
    '....#++++++#....',
    '......#@@#......',
    '..####@@@@####..',
    '.#++@@####@@++#.',
    '.#++@@@@@@@@++#.',
    '.#@@@@@@@@@@@@#.',
    '..#@@@@@@@@@@#..',
    '...#++++++++#...',
    '...#@@@@@@@@#...',
    '..##@@@@@@@@##..',
    '.#++++++++++++#.',
    '.##############.',
    '................',
  ],
  queen: [
    '.##....##....##.',
    '.#+#..#++#..#+#.',
    '..#....##....#..',
    '.#@@#.#@@#.#@@#.',
    '.#@+@#@++@#@+@#.',
    '..#@@@@@@@@@@#..',
    '..#++@@@@@@++#..',
    '...#@@@@@@@@#...',
    '...#++++++++#...',
    '...#@@@@@@@@#...',
    '..##@@@@@@@@##..',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
  ],
  rook: [
    '..###..##..###..',
    '..#+#..++..#+#..',
    '..#@@##@@##@@#..',
    '..#++++++++++#..',
    '..#@@@@@@@@@@#..',
    '...#@@@@@@@@#...',
    '...#++@@@@@@#...',
    '...#@@@@@@@@#...',
    '...#@@@@@@@@#...',
    '...#@@@@@@@@#...',
    '..##++++++++##..',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
  ],
  bishop: [
    '......####......',
    '......#++#......',
    '.....#@@@@#.....',
    '....#@@++@@#....',
    '...#@@+##+@@#...',
    '...#@@+@@+@@#...',
    '...#@@@@@@@@#...',
    '....#@@@@@@#....',
    '....#++++++#....',
    '.....#@@@@#.....',
    '...##@@@@@@##...',
    '..#++++++++++#..',
    '.#@@@@@@@@@@@@#.',
    '.#++++++++++++#.',
    '.##############.',
    '................',
  ],
  knight: [
    '.....#####......',
    '....#++++@#.....',
    '...#@@##@@@#....',
    '..#++@@@@@@@#...',
    '.#@@@@@@@@@@#...',
    '.#####@@@@@@#...',
    '.....#@@@@@@#...',
    '....#++@@@@@#...',
    '...#@@@@@@@@#...',
    '...#@@@@@@@@#...',
    '..#++++++++++#..',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
  ],
  pawn: [
    '................',
    '.....######.....',
    '....#++@@@@#....',
    '....#+@@@@@#....',
    '....#@@@@@@#....',
    '.....######.....',
    '.....#++++#.....',
    '....#@@@@@@#....',
    '....#@@@@@@#....',
    '...#@@@@@@@@#...',
    '...#++++++++#...',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
  ],
  dragon: [
    '.##..........##.',
    '#++#..####..#++#',
    '#@+@##@++@##@+@#',
    '.#@@@@@@@@@@@@#.',
    '..#@@##@@##@@#..',
    '..#@@@@@@@@@@#..',
    '...#+++@@+++#...',
    '...#@@@@@@@@#...',
    '..#@@@@@@@@@@#..',
    '..#@@#@@@@#@@#..',
    '...##.####.##...',
    '..#++++++++++#..',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
    '................',
  ],
  wizard: [
    '.......##.......',
    '......#++#......',
    '.....#@@@@#.....',
    '....#@@++@@#....',
    '...#@@@@@@@@#...',
    '..#@@@@@@@@@@#..',
    '.##############.',
    '..#++@@@@@@++#..',
    '...#@@@@@@@@#...',
    '...#@@@++@@@#...',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
    '................',
  ],
  cannon: [
    '................',
    '........#####...',
    '.....###++++@#..',
    '..###@@@@@@@@#..',
    '.#++@@@@@@@##...',
    '.#@@@@@@###.....',
    '..######........',
    '....#####.......',
    '...#++@@@#......',
    '...#@@@@@#......',
    '...#@@@@@#......',
    '..##+++++##.....',
    '.#@@@@@@@@@@#...',
    '.############...',
    '................',
    '................',
  ],
  samurai: [
    '.##..........##.',
    '.#+#..####..#+#.',
    '..#+#@++++@#+#..',
    '...##@@@@@@##...',
    '..#@@@@@@@@@@#..',
    '..#@##@@@@##@#..',
    '..#@@#++++#@@#..',
    '...#@@@@@@@@#...',
    '...###@@@@###...',
    '..#++@@@@@@++#..',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
    '................',
  ],
  sniper: [
    '.....######.....',
    '...##++@@++##...',
    '..#@@..@@..@@#..',
    '.#@+...@@...+@#.',
    '.#@@@@@++@@@@@#.',
    '.#@+...@@...+@#.',
    '..#@@..@@..@@#..',
    '...##++@@++##...',
    '.....######.....',
    '.....#@@@@#.....',
    '....#++++++#....',
    '...#@@@@@@@@#...',
    '..#++++++++++#..',
    '..############..',
    '................',
    '................',
  ],
  golem: [
    '..############..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.#@@##@@@@##@@#.',
    '.#@@@@@@@@@@@@#.',
    '.#@@########@@#.',
    '.#@@@@@@@@@@@@#.',
    '.#++@@@@@@@@++#.',
    '.#@@@@@@@@@@@@#.',
    '.#@@@@@@@@@@@@#.',
    '..#@@@@@@@@@@#..',
    '.#++++++++++++#.',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
    '................',
  ],
  assassin: [
    '.......##.......',
    '......#++#......',
    '.....#@@@@#.....',
    '....#@@++@@#....',
    '...#@@+@@+@@#...',
    '..#@@+@@@@+@@#..',
    '.#@@@@@@@@@@@@#.',
    '..#@@@@@@@@@@#..',
    '...#@@@@@@@@#...',
    '....#++++++#....',
    '.....#@@@@#.....',
    '...#++++++++#...',
    '..#@@@@@@@@@@#..',
    '..############..',
    '................',
    '................',
  ],
  sentinel: [
    '..############..',
    '.#++++++++++++#.',
    '.#@@@@@++@@@@@#.',
    '.#@@@@@++@@@@@#.',
    '.#@@++++++++@@#.',
    '.#@@@@@++@@@@@#.',
    '.#@@@@@++@@@@@#.',
    '..#@@@@@@@@@@#..',
    '..#@@@@@@@@@@#..',
    '...#@@@@@@@@#...',
    '....#++++++#....',
    '.....#@@@@#.....',
    '..#++++++++++#..',
    '..############..',
    '................',
    '................',
  ],
  phoenix: [
    '.#............#.',
    '#@#....##....#@#',
    '#++#..#++#..#++#',
    '.#@@##@@@@##@@#.',
    '..#@@@@@@@@@@#..',
    '..#++@@@@@@++#..',
    '...#@@@@@@@@#...',
    '..#@@#@@@@#@@#..',
    '.#@@#.#++#.#@@#.',
    '.#@#..#@@#..#@#.',
    '.....#++++#.....',
    '....#@@@@@@#....',
    '..#++++++++++#..',
    '..############..',
    '................',
    '................',
  ],
  jester: [
    '.##....##....##.',
    '#++#..#++#..#++#',
    '.#@@##@@@@##@@#.',
    '..#++@@@@@@++#..',
    '...#@@@@@@@@#...',
    '...#@@#@@#@@#...',
    '...#@@@@@@@@#...',
    '....#++++++#....',
    '...#@@@@@@@@#...',
    '..#@@@@@@@@@@#..',
    '..#++++++++++#..',
    '.#@@@@@@@@@@@@#.',
    '.##############.',
    '................',
    '................',
    '................',
  ],
  spider: [
    '.#............#.',
    '..#..######..#..',
    '...##++@@++##...',
    '.##@@@@@@@@@@##.',
    '#..#@@@@@@@@#..#',
    '...#@@#@@#@@#...',
    '.##.########.##.',
    '#...#++++++#...#',
    '...#@@@@@@@@#...',
    '..#..........#..',
    '.#............#.',
    '..#++++++++++#..',
    '..############..',
    '................',
    '................',
    '................',
  ],
};

function getPixelSpriteRows(glyph: PieceGlyph): string[] {
  if (PIXEL_SPRITES[glyph]) return PIXEL_SPRITES[glyph];
  const fallbackMap: Record<PieceGlyph, string> = {
    king: 'king',
    queen: 'queen',
    rook: 'rook',
    bishop: 'bishop',
    knight: 'knight',
    pawn: 'pawn',
    archbishop: 'bishop',
    chancellor: 'rook',
    cannon: 'cannon',
    camel: 'knight',
    dragon: 'dragon',
    wizard: 'wizard',
    assassin: 'assassin',
    sentinel: 'sentinel',
    valkyrie: 'queen',
    golem: 'golem',
    phoenix: 'phoenix',
    chronos: 'sniper',
    paladin: 'sentinel',
    sniper: 'sniper',
    titan: 'golem',
    pegasus: 'phoenix',
    hydra: 'dragon',
    necromancer: 'wizard',
    samurai: 'samurai',
    sphinx: 'king',
    jester: 'jester',
    monolith: 'rook',
    spider: 'spider',
    griffin: 'phoenix',
  };
  return PIXEL_SPRITES[fallbackMap[glyph]] || PIXEL_SPRITES.sentinel;
}

function getGlyphGeometry(glyph: PieceGlyph, styleId: PieceStyleId): React.ReactNode {
  const isGeo = styleId === 'geometric';

  switch (glyph) {
    case 'king':
      return isGeo ? (
        <g>
          <path d="M22 6v8M18 10h8" strokeWidth="2.6" strokeLinecap="round" fill="none" />
          <polygon points="12,35 14,17 22,13 30,17 32,35" />
          <rect x="10" y="36" width="24" height="4" rx="1.5" />
        </g>
      ) : (
        <g>
          <path d="M22 6v6M19 9h6" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <path d="M22 13c-3 0-6 2-8 5-2 3-1 8 1 11h14c2-3 3-8 1-11-2-3-5-5-8-5z" />
          <path d="M13 33h18v4H13z" />
          <rect x="11" y="37" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'queen':
      return isGeo ? (
        <g>
          <polygon points="9,15 15,27 22,12 29,27 35,15 32,35 12,35" />
          <circle cx="9" cy="13" r="2" />
          <circle cx="22" cy="9" r="2.2" />
          <circle cx="35" cy="13" r="2" />
          <rect x="11" y="36" width="22" height="4" rx="1.5" />
        </g>
      ) : (
        <g>
          <circle cx="9" cy="14" r="2.2" />
          <circle cx="15.5" cy="10.5" r="2.2" />
          <circle cx="22" cy="9" r="2.4" />
          <circle cx="28.5" cy="10.5" r="2.2" />
          <circle cx="35" cy="14" r="2.2" />
          <path d="M10 17l5 11 1.5-14 5.5 13 5.5-13 1.5 14 5-11-2 16H12z" />
          <rect x="11" y="35" width="22" height="4.5" rx="1.5" />
        </g>
      );

    case 'rook':
      return isGeo ? (
        <g>
          <path d="M12 10h4v4h4v-4h4v4h4v-4h4v9l-3 3v12H15V22l-3-3z" />
          <rect x="11" y="35" width="22" height="4.5" rx="1.5" />
        </g>
      ) : (
        <g>
          <path d="M11 10h4.5v3.5h4V10h5v3.5h4V10H33v7l-3 3v12l2.5 3H11.5L14 32V20l-3-3z" />
          <rect x="10.5" y="36" width="23" height="4" rx="1.5" />
        </g>
      );

    case 'bishop':
      return isGeo ? (
        <g>
          <circle cx="22" cy="9" r="2.3" />
          <polygon points="22,12 31,26 27,34 17,34 13,26" />
          <path d="M19 20l6 6" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      ) : (
        <g>
          <circle cx="22" cy="8.5" r="2.5" />
          <path d="M22 12c-5 4-8 10-7 16 1 3 3 5 3 6h8c0-1 2-3 3-6 1-6-2-12-7-16z" />
          <path d="M19 21l6 6" strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'knight':
      return isGeo ? (
        <g>
          <polygon points="14,35 16,20 12,17 20,9 29,11 32,20 26,23 29,35" />
          <rect x="11" y="36" width="22" height="4" rx="1.5" />
        </g>
      ) : (
        <g>
          <path d="M14 35c0-6 2-10 4-13-2 0-5 1-6-1-1-2 2-6 5-8 2-2 3-4 6-4 5 0 9 5 9 13 0 5-1 9-3 13H14z" />
          <rect x="11" y="36" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'pawn':
      return isGeo ? (
        <g>
          <circle cx="22" cy="15" r="5" />
          <polygon points="15,35 18,22 26,22 29,35" />
          <rect x="12" y="36" width="20" height="4" rx="1.5" />
        </g>
      ) : (
        <g>
          <circle cx="22" cy="14" r="5.2" />
          <path d="M18 20h8l1.5 6.5c2 2.5 3.5 5 3.5 8.5H13c0-3.5 1.5-6 3.5-8.5z" />
          <rect x="11.5" y="36" width="21" height="4" rx="1.5" />
        </g>
      );

    case 'archbishop':
      return (
        <g>
          <circle cx="22" cy="8.5" r="2.2" />
          <path d="M22 11c-5 4-7 10-6 15l-4 3v5h20v-5l-4-3c1-5-1-11-6-15z" />
          <path d="M18 19h8M22 15v8" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'chancellor':
      return (
        <g>
          <path d="M12 10h5v4h10v-4h5v8l-4 3v13H14V21l-2-3z" />
          <polygon points="22,17 28,25 22,30 16,25" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'cannon':
      return (
        <g>
          <path d="M10 18l20-7 3 6-18 9z" />
          <circle cx="17" cy="30" r="6" />
          <rect x="11" y="36" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'camel':
      return (
        <g>
          <path d="M11 34l3-13c1-4 4-6 6-3 2 3 4 3 6-2 2-5 6-7 8-4 1 2 0 5-2 7l2 15H11z" />
          <rect x="10.5" y="35.5" width="23" height="4" rx="1.5" />
        </g>
      );

    case 'wizard':
      return (
        <g>
          <polygon points="22,7 31,24 13,24" />
          <path d="M10 25h24l-4 10H14z" />
          <circle cx="22" cy="18" r="2" />
          <rect x="11" y="36" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'dragon':
      return (
        <g>
          <path d="M11 26L8 12l9 6 5-10 5 10 9-6-3 14-5 8H16z" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'assassin':
      return (
        <g>
          <polygon points="22,7 33,22 22,35 11,22" />
          <path d="M17 20l5-5 5 5" strokeWidth="2" fill="none" />
          <rect x="12" y="36" width="20" height="3.5" rx="1.5" />
        </g>
      );

    case 'sentinel':
      return (
        <g>
          <path d="M12 10h20v13c0 7-10 12-10 12s-10-5-10-12z" />
          <path d="M22 14v13M17 20h10" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'valkyrie':
      return (
        <g>
          <path d="M9 12l6 8 7-11 7 11 6-8-4 15-9 8-9-8z" />
          <path d="M22 15v13" strokeWidth="2" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'phoenix':
      return (
        <g>
          <path d="M22 8l5 9 10-4-6 12 4 9-13-4-13 4 4-9-6-12 10 4z" />
          <rect x="12" y="36" width="20" height="3.5" rx="1.5" />
        </g>
      );

    case 'golem':
      return (
        <g>
          <rect x="12" y="10" width="20" height="24" rx="3" />
          <path d="M17 18h10M17 25h10" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="10" y="35.5" width="24" height="4.5" rx="1.5" />
        </g>
      );

    case 'chronos':
      return (
        <g>
          <path d="M13 10h18l-7 12 7 12H13l7-12z" />
          <rect x="11" y="8" width="22" height="3" rx="1" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    // --- 12 New Varied Predefined Icons ---
    case 'paladin':
      return (
        <g>
          <path d="M22 7l10 5v10c0 6-4.5 10.5-10 13-5.5-2.5-10-7-10-13V12z" />
          <path d="M22 13v14M16 19h12" strokeWidth="2.4" strokeLinecap="round" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'sniper':
      return (
        <g>
          <circle cx="22" cy="19" r="9.5" fill="none" strokeWidth="2.2" />
          <circle cx="22" cy="19" r="3" />
          <path d="M22 6v6M22 26v6M9 19h6M29 19h6" strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="12" y="36" width="20" height="3.5" rx="1.5" />
        </g>
      );

    case 'titan':
      return (
        <g>
          <polygon points="14,9 30,9 35,20 30,34 14,34 9,20" />
          <polygon points="22,14 27,22 22,29 17,22" fill="none" strokeWidth="2" />
          <rect x="10" y="35.5" width="24" height="4.5" rx="1.5" />
        </g>
      );

    case 'pegasus':
      return (
        <g>
          <path d="M10 16l8 3c2-5 5-9 10-10l4 5-5 4 4 8-3 8H15l1-9-7-3z" />
          <path d="M11 19l7 2" strokeWidth="1.8" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'hydra':
      return (
        <g>
          <circle cx="13" cy="13" r="2.6" />
          <circle cx="22" cy="9" r="2.8" />
          <circle cx="31" cy="13" r="2.6" />
          <path d="M13 16c0 5 4 7 6 10l-4 8h14l-4-8c2-3 6-5 6-10M22 12v14" strokeWidth="2.1" fill="none" />
          <path d="M15 27h14l2 7H13z" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'necromancer':
      return (
        <g>
          <circle cx="22" cy="16" r="7" />
          <circle cx="19.5" cy="15.5" r="1.4" />
          <circle cx="24.5" cy="15.5" r="1.4" />
          <path d="M15 23l-3 11h20l-3-11z" />
          <path d="M22 6v4" strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'samurai':
      return (
        <g>
          <path d="M11 10l11 6 11-6-3 7c2 3 3 8 2 13l-10 4-10-4c-1-5 0-10 2-13z" />
          <path d="M17 21h10" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    case 'sphinx':
      return (
        <g>
          <circle cx="22" cy="14" r="4.5" />
          <path d="M16 18l-5 15h22l-5-15z" />
          <path d="M10 15l6 4M34 15l-6 4" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          <rect x="10.5" y="35.5" width="23" height="4" rx="1.5" />
        </g>
      );

    case 'jester':
      return (
        <g>
          <circle cx="10" cy="13" r="2.2" />
          <circle cx="22" cy="9" r="2.4" />
          <circle cx="34" cy="13" r="2.2" />
          <path d="M11 15l6 8 5-11 5 11 6-8-3 19H14z" />
          <rect x="11.5" y="35.5" width="21" height="4" rx="1.5" />
        </g>
      );

    case 'monolith':
      return (
        <g>
          <polygon points="22,6 29,15 28,34 16,34 15,15" />
          <path d="M22 13v15M18 19h8" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <rect x="11" y="35.5" width="22" height="4" rx="1.5" />
        </g>
      );

    case 'spider':
      return (
        <g>
          <circle cx="22" cy="21" r="6" />
          <circle cx="22" cy="13" r="3.2" />
          <path
            d="M17 17l-7-5M16 21l-8 0M17 25l-7 6M27 17l7-5M28 21l8 0M27 25l7 6"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="12" y="36" width="20" height="3.5" rx="1.5" />
        </g>
      );

    case 'griffin':
      return (
        <g>
          <path d="M9 11l8 7 5-9 5 9 8-7-3 13-10 10-10-10z" />
          <circle cx="22" cy="20" r="2.5" />
          <rect x="11" y="36" width="22" height="3.5" rx="1.5" />
        </g>
      );

    default:
      return (
        <g>
          <polygon points="22,9 33,21 28,34 16,34 11,21" />
          <circle cx="22" cy="22" r="3.5" />
          <rect x="12" y="36" width="20" height="3.5" rx="1.5" />
        </g>
      );
  }
}

export const ChessPieceSvg: React.FC<Props> = ({
  glyph,
  color,
  styleId,
  code,
  className = 'block w-full h-full',
}) => {
  const uid = useId().replace(/:/g, '');
  const isWhite = color === 'w';

  // --- Special Skin 1: Authentic 8-Bit Pixel Art (UNCHANGED) ---
  if (styleId === 'pixel_8bit') {
    const rows = getPixelSpriteRows(glyph);
    const outlineCol = isWhite ? '#1D2B19' : '#D7E894';
    const bodyCol = isWhite ? '#F4FCE3' : '#1E2A1A';
    const highlightCol = isWhite ? '#C4E07B' : '#4E7A38';

    return (
      <svg
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        className={className}
        aria-hidden="true"
      >
        {rows.map((rowStr, y) =>
          Array.from(rowStr).map((ch, x) => {
            if (ch === '.') return null;
            const pxFill =
              ch === '#'
                ? outlineCol
                : ch === '+'
                  ? highlightCol
                  : bodyCol;
            return (
              <rect
                key={`${x}-${y}`}
                x={x}
                y={y}
                width={1}
                height={1}
                fill={pxFill}
              />
            );
          })
        )}
      </svg>
    );
  }

  // --- Special Skin 2: Cianotipia Orbital (CAD Blueprint & Vector Reticle) ---
  if (styleId === 'blueprint') {
    const hatchBpId = `bp_hatch_${uid}`;
    const bpFill = isWhite ? '#E6F6FF' : '#071B33';
    const bpStroke = isWhite ? '#FFFFFF' : '#38BDF8';
    const bpAccent = isWhite ? '#7DD3FC' : '#BAE6FD';
    return (
      <svg
        viewBox="0 0 44 44"
        className={className}
        style={{ filter: 'drop-shadow(0 0 3px rgba(56, 189, 248, 0.35))' }}
        aria-hidden="true"
      >
        <defs>
          <pattern id={hatchBpId} width="3.5" height="3.5" patternTransform="rotate(-45)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="3.5" stroke={bpStroke} strokeWidth="0.7" strokeOpacity="0.32" />
          </pattern>
        </defs>
        {/* Orbital drafting reticle & crosshair axes */}
        <circle
          cx="22"
          cy="22"
          r="18.5"
          fill="none"
          stroke={bpAccent}
          strokeWidth="0.65"
          strokeDasharray="1.8 2.4"
          strokeOpacity="0.45"
        />
        <path
          d="M4 9V4h5M35 4h5v5M4 35v5h5M40 35v5h-5M22 2v3M22 39v3M2 22h3M39 22h3"
          fill="none"
          stroke={bpStroke}
          strokeWidth="0.95"
          strokeOpacity="0.55"
        />
        {/* Offset cyan projection trace */}
        <g
          fill="none"
          stroke={bpAccent}
          strokeWidth="0.9"
          strokeDasharray="2 1.6"
          strokeOpacity="0.68"
          transform="translate(2.1, 2.1) scale(0.91)"
        >
          {getGlyphGeometry(glyph, 'geometric')}
        </g>
        {/* Main blueprint wireframe body */}
        <g
          fill={bpFill}
          fillOpacity={isWhite ? '0.26' : '0.82'}
          stroke={bpStroke}
          strokeWidth="1.9"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {getGlyphGeometry(glyph, 'geometric')}
        </g>
        {/* Technical cross-hatch overlay on dark pieces */}
        {!isWhite && (
          <g fill={`url(#${hatchBpId})`} stroke="none">
            {getGlyphGeometry(glyph, 'geometric')}
          </g>
        )}
        {/* CAD vertex control nodes */}
        <circle cx="22" cy="8.5" r="1.35" fill={bpAccent} />
        <circle cx="11.5" cy="37.5" r="1.15" fill={bpStroke} />
        <circle cx="32.5" cy="37.5" r="1.15" fill={bpStroke} />
        {code && !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(glyph) && (
          <text
            x="22"
            y="33.5"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={bpStroke}
          >
            {code}
          </text>
        )}
      </svg>
    );
  }

  // --- Special Skin 3: Jade y Kintsugi (Imperial Porcelain, Nephrite & Golden Veins) ---
  if (styleId === 'jade_gold') {
    const gradId = `jade_grad_${uid}`;
    const clipId = `jade_clip_${uid}`;
    const jadeStroke = isWhite ? '#1D4D40' : '#F3D06B';
    const goldPrimary = '#E5B94B';
    const goldShine = '#FFF1B8';
    return (
      <svg
        viewBox="0 0 44 44"
        className={className}
        style={{ filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.52))' }}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            {isWhite ? (
              <>
                <stop offset="0%" stopColor="#FFFDF7" />
                <stop offset="55%" stopColor="#EFE8D4" />
                <stop offset="100%" stopColor="#D7CCAE" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#1E6B56" />
                <stop offset="55%" stopColor="#12473A" />
                <stop offset="100%" stopColor="#092921" />
              </>
            )}
          </linearGradient>
          <clipPath id={clipId}>
            {getGlyphGeometry(glyph, 'staunton')}
          </clipPath>
        </defs>
        <g
          fill={`url(#${gradId})`}
          stroke={jadeStroke}
          strokeWidth="2.1"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {getGlyphGeometry(glyph, 'staunton')}
        </g>
        {/* Golden Kintsugi crack veins clipped inside the piece */}
        <g clipPath={`url(#${clipId})`} fill="none" strokeLinecap="round">
          <path
            d="M12 18l7 4-3 6 8 5M29 15l-5 6 4 6M19 13l3 4"
            stroke={goldPrimary}
            strokeWidth="1.25"
            strokeOpacity="0.92"
          />
          <path
            d="M12.3 18.2l6.7 3.8-3 6 8 5"
            stroke={goldShine}
            strokeWidth="0.45"
            strokeOpacity="0.85"
          />
        </g>
        {/* Double gold hairline rim & gleaming 24k pedestal */}
        <g
          fill="none"
          stroke={goldPrimary}
          strokeWidth="0.65"
          strokeOpacity="0.72"
          strokeLinejoin="round"
        >
          {getGlyphGeometry(glyph, 'staunton')}
        </g>
        <rect x="10.5" y="35.8" width="23" height="3.5" rx="1.4" fill={goldPrimary} stroke="#231B07" strokeWidth="0.85" />
        <line x1="12.5" y1="36.8" x2="31.5" y2="36.8" stroke={goldShine} strokeWidth="0.6" strokeOpacity="0.85" />
        <circle cx="22" cy="8.5" r="1.75" fill={goldPrimary} stroke="#231B07" strokeWidth="0.55" />
        <circle cx="21.5" cy="8" r="0.55" fill={goldShine} />
        {code && !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(glyph) && (
          <text
            x="22"
            y="32.5"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={isWhite ? '#134035' : '#FFF1B8'}
          >
            {code}
          </text>
        )}
      </svg>
    );
  }

  // --- Special Skin 4: Códice Alquímico (Illuminated Manuscript, Halo & Vermilion Crest) ---
  if (styleId === 'ink_woodcut') {
    const hatchId = `hatch_${uid}`;
    const paperFill = isWhite ? '#F9EDD6' : '#2C1B10';
    const inkStroke = isWhite ? '#24150B' : '#EED7B2';
    const vermilion = '#C83E2B';
    return (
      <svg viewBox="0 0 44 44" className={className} aria-hidden="true">
        <defs>
          <pattern id={hatchId} width="3.8" height="3.8" patternTransform="rotate(42)" patternUnits="userSpaceOnUse">
            <line x1="0" y1="0" x2="0" y2="3.8" stroke={inkStroke} strokeWidth="0.85" strokeOpacity="0.34" />
          </pattern>
        </defs>
        {/* Celestial manuscript halo & alchemical diamond sigil */}
        <circle
          cx="22"
          cy="19"
          r="15.5"
          fill="none"
          stroke={vermilion}
          strokeWidth="0.85"
          strokeOpacity="0.6"
          strokeDasharray="2.5 1.8"
        />
        <polygon
          points="22,3.5 36.5,19 22,34.5 7.5,19"
          fill="none"
          stroke={inkStroke}
          strokeWidth="0.65"
          strokeOpacity="0.38"
        />
        <g
          fill={paperFill}
          stroke={inkStroke}
          strokeWidth="2.3"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {getGlyphGeometry(glyph, 'staunton')}
        </g>
        <g fill={`url(#${hatchId})`} stroke="none">
          {getGlyphGeometry(glyph, 'staunton')}
        </g>
        {/* Rubricated vermilion ink accents */}
        <circle cx="22" cy="8.8" r="1.7" fill={vermilion} stroke={inkStroke} strokeWidth="0.6" />
        <line x1="12.5" y1="36.2" x2="31.5" y2="36.2" stroke={vermilion} strokeWidth="1.2" strokeLinecap="round" />
        {code && !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(glyph) && (
          <text
            x="22"
            y="33.5"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={inkStroke}
          >
            {code}
          </text>
        )}
      </svg>
    );
  }

  // --- Special Skin 5: Silicio Cuántico (Hex Silicon Die, Dual Cyan + Copper Traces) ---
  if (styleId === 'circuit') {
    const pcbFill = isWhite ? '#E5F7F5' : '#0B131C';
    const pcbStroke = isWhite ? '#0F5C53' : '#2DD4BF';
    const traceCyan = isWhite ? '#0D9488' : '#5EEAD4';
    const traceCopper = isWhite ? '#D97706' : '#F59E0B';
    return (
      <svg
        viewBox="0 0 44 44"
        className={className}
        style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.6))' }}
        aria-hidden="true"
      >
        {/* Hexagonal silicon wafer frame & IC pins */}
        <polygon
          points="22,3 38,11.5 38,32.5 22,41 6,32.5 6,11.5"
          fill="none"
          stroke={traceCyan}
          strokeWidth="0.7"
          strokeOpacity="0.35"
        />
        <path
          d="M14 40v2.5M18 40v2.5M22 40v2.5M26 40v2.5M30 40v2.5"
          stroke={traceCopper}
          strokeWidth="1.15"
          strokeLinecap="round"
          strokeOpacity="0.8"
        />
        <g
          fill={pcbFill}
          stroke={pcbStroke}
          strokeWidth="1.9"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          {getGlyphGeometry(glyph, 'geometric')}
        </g>
        {/* Dual cyan + copper PCB traces & micro-vias */}
        <path
          d="M22 14v9l-4.5 4.5v5M22 23l4.5 4.5v5"
          fill="none"
          stroke={traceCyan}
          strokeWidth="1.25"
          strokeLinecap="round"
        />
        <path
          d="M15 21h3.5l2.5 2h2l2.5-2H29"
          fill="none"
          stroke={traceCopper}
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle cx="22" cy="14" r="1.65" fill={traceCopper} />
        <circle cx="17.5" cy="32.5" r="1.35" fill={traceCyan} />
        <circle cx="26.5" cy="32.5" r="1.35" fill={traceCyan} />
        {code && !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(glyph) && (
          <text
            x="22"
            y="33.5"
            textAnchor="middle"
            fontSize="8"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
            fill={isWhite ? '#0E4C46' : '#99F6E4'}
          >
            {code}
          </text>
        )}
      </svg>
    );
  }

  // --- Standard 4 Styles ---
  const fill = isWhite ? '#F6F1E7' : '#1E2229';
  const stroke = isWhite ? '#2C241D' : '#E7DEC8';
  const innerStroke = isWhite ? '#3E3228' : '#D99B43';

  if (styleId === 'engraved') {
    return (
      <svg viewBox="0 0 44 44" className={className} aria-hidden="true">
        <circle
          cx="22"
          cy="22"
          r="18"
          fill={fill}
          stroke={stroke}
          strokeWidth="2.2"
        />
        <circle
          cx="22"
          cy="22"
          r="14.5"
          fill="none"
          stroke={innerStroke}
          strokeWidth="1"
          strokeOpacity="0.6"
        />
        <g transform="translate(4.4, 4.4) scale(0.8)" fill={stroke} stroke={stroke} strokeWidth="0.6">
          {getGlyphGeometry(glyph, 'geometric')}
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 44 44"
      className={className}
      style={{
        filter: isWhite
          ? 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))'
          : 'drop-shadow(0 2px 3px rgba(0,0,0,0.6))',
      }}
      aria-hidden="true"
    >
      <g
        fill={fill}
        stroke={stroke}
        strokeWidth={styleId === 'tactical' ? '2.1' : '1.7'}
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {getGlyphGeometry(glyph, styleId)}
      </g>
      {code && !['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'].includes(glyph) && (
        <text
          x="22"
          y="33.5"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
          fill={isWhite ? '#2C241D' : '#F3EFEA'}
          stroke="none"
        >
          {code}
        </text>
      )}
    </svg>
  );
};
