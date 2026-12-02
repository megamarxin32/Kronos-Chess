export type BoardThemeId =
  | 'slate_walnut'
  | 'oak_ivory'
  | 'graphite_brass'
  | 'emerald_linen'
  | 'editorial_marble'
  | 'pixel_8bit'
  | 'blueprint_cyan'
  | 'imperial_jade'
  | 'parchment_ink'
  | 'cyber_circuit';

export type PieceStyleId =
  | 'staunton'
  | 'geometric'
  | 'engraved'
  | 'tactical'
  | 'pixel_8bit'
  | 'blueprint'
  | 'jade_gold'
  | 'ink_woodcut'
  | 'circuit';

export type BoardPatternId = 'none' | 'pixel' | 'blueprint' | 'jade' | 'parchment' | 'circuit';

export interface ThemePaletteMode {
  canvas: string;
  surface: string;
  elevated: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentText: string;
}

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  subtitle: string;
  lightSquare: string;
  darkSquare: string;
  frameBg: string;
  frameBorder: string;
  coordColor: string;
  highlightSelected: string;
  highlightLastMove: string;
  accentHex: string;
  boardPattern?: BoardPatternId;
  isSpecialSkin?: boolean;
  darkUi: ThemePaletteMode;
  lightUi: ThemePaletteMode;
}

export const BOARD_THEMES: Record<BoardThemeId, BoardTheme> = {
  slate_walnut: {
    id: 'slate_walnut',
    name: 'Pizarra y Nogal',
    subtitle: 'Pizarra mate y madera cálida',
    lightSquare: '#C8A97E',
    darkSquare: '#5C3D28',
    frameBg: '#191E26',
    frameBorder: '#2C3440',
    coordColor: '#9AA2B1',
    highlightSelected: 'rgba(217, 155, 67, 0.45)',
    highlightLastMove: 'rgba(217, 155, 67, 0.24)',
    accentHex: '#D99B43',
    boardPattern: 'none',
    darkUi: {
      canvas: '#13161B',
      surface: '#1B2028',
      elevated: '#232934',
      text: '#F3EFEA',
      muted: '#9AA2B1',
      border: 'rgba(255, 255, 255, 0.1)',
      accent: '#C9832B',
      accentHover: '#DA943B',
      accentSoft: 'rgba(217, 155, 67, 0.16)',
      accentText: '#F0B65E',
    },
    lightUi: {
      canvas: '#F4EFE8',
      surface: '#EAE2D6',
      elevated: '#FFFDF9',
      text: '#1D1814',
      muted: '#665C52',
      border: 'rgba(29, 24, 20, 0.12)',
      accent: '#9E6218',
      accentHover: '#B57423',
      accentSoft: 'rgba(158, 98, 24, 0.12)',
      accentText: '#8C530E',
    },
  },
  oak_ivory: {
    id: 'oak_ivory',
    name: 'Roble y Marfil',
    subtitle: 'Carpintería clásica cálida',
    lightSquare: '#EBD9C1',
    darkSquare: '#9E6B43',
    frameBg: '#2A1D14',
    frameBorder: '#473224',
    coordColor: '#D6C2A8',
    highlightSelected: 'rgba(217, 155, 67, 0.48)',
    highlightLastMove: 'rgba(217, 155, 67, 0.25)',
    accentHex: '#D98A3C',
    boardPattern: 'none',
    darkUi: {
      canvas: '#1A130E',
      surface: '#241B14',
      elevated: '#2F231A',
      text: '#F6EDE2',
      muted: '#C0AE9B',
      border: 'rgba(246, 237, 226, 0.12)',
      accent: '#C4712B',
      accentHover: '#D98238',
      accentSoft: 'rgba(217, 138, 60, 0.18)',
      accentText: '#F3AD68',
    },
    lightUi: {
      canvas: '#FAF4EB',
      surface: '#EFE5D5',
      elevated: '#FFFFFF',
      text: '#261A10',
      muted: '#6E5A49',
      border: 'rgba(38, 26, 16, 0.12)',
      accent: '#9A541C',
      accentHover: '#B36526',
      accentSoft: 'rgba(154, 84, 28, 0.12)',
      accentText: '#864612',
    },
  },
  graphite_brass: {
    id: 'graphite_brass',
    name: 'Grafito y Latón',
    subtitle: 'Contraste nocturno metálico',
    lightSquare: '#4E5866',
    darkSquare: '#232830',
    frameBg: '#12151A',
    frameBorder: '#343C47',
    coordColor: '#C9A86A',
    highlightSelected: 'rgba(229, 179, 86, 0.42)',
    highlightLastMove: 'rgba(229, 179, 86, 0.2)',
    accentHex: '#E5B356',
    boardPattern: 'none',
    darkUi: {
      canvas: '#0E1014',
      surface: '#161A20',
      elevated: '#1F242C',
      text: '#ECEFF4',
      muted: '#94A0B2',
      border: 'rgba(229, 179, 86, 0.16)',
      accent: '#B98C36',
      accentHover: '#CFA044',
      accentSoft: 'rgba(229, 179, 86, 0.15)',
      accentText: '#E8BC68',
    },
    lightUi: {
      canvas: '#EEF0F3',
      surface: '#E1E5EA',
      elevated: '#FFFFFF',
      text: '#14181F',
      muted: '#525C6B',
      border: 'rgba(20, 24, 31, 0.13)',
      accent: '#8D6920',
      accentHover: '#A37B29',
      accentSoft: 'rgba(141, 105, 32, 0.12)',
      accentText: '#785714',
    },
  },
  emerald_linen: {
    id: 'emerald_linen',
    name: 'Bosque Esmeralda',
    subtitle: 'Torneo clásico en paño verde',
    lightSquare: '#E7E9DF',
    darkSquare: '#356854',
    frameBg: '#16241E',
    frameBorder: '#2A4338',
    coordColor: '#B8CBBF',
    highlightSelected: 'rgba(46, 160, 114, 0.45)',
    highlightLastMove: 'rgba(46, 160, 114, 0.22)',
    accentHex: '#2FA677',
    boardPattern: 'none',
    darkUi: {
      canvas: '#0F1814',
      surface: '#16231D',
      elevated: '#1E2F27',
      text: '#EDF3EF',
      muted: '#9AB3A5',
      border: 'rgba(200, 230, 212, 0.12)',
      accent: '#278760',
      accentHover: '#319E72',
      accentSoft: 'rgba(47, 166, 119, 0.17)',
      accentText: '#5CD2A2',
    },
    lightUi: {
      canvas: '#F2F5F1',
      surface: '#E4EAE3',
      elevated: '#FFFFFF',
      text: '#13221B',
      muted: '#4B6357',
      border: 'rgba(19, 34, 27, 0.12)',
      accent: '#1E6E4E',
      accentHover: '#26845F',
      accentSoft: 'rgba(30, 110, 78, 0.12)',
      accentText: '#175B40',
    },
  },
  editorial_marble: {
    id: 'editorial_marble',
    name: 'Mármol Editorial',
    subtitle: 'Piedra y tinta monocroma',
    lightSquare: '#DFDDD7',
    darkSquare: '#4C5057',
    frameBg: '#1B1D20',
    frameBorder: '#35383E',
    coordColor: '#A7AAB0',
    highlightSelected: 'rgba(148, 163, 184, 0.45)',
    highlightLastMove: 'rgba(148, 163, 184, 0.22)',
    accentHex: '#94A3B8',
    boardPattern: 'none',
    darkUi: {
      canvas: '#121315',
      surface: '#1A1C1F',
      elevated: '#23262A',
      text: '#F2F2F0',
      muted: '#9B9FA6',
      border: 'rgba(255, 255, 255, 0.11)',
      accent: '#566171',
      accentHover: '#687487',
      accentSoft: 'rgba(148, 163, 184, 0.16)',
      accentText: '#CBD5E1',
    },
    lightUi: {
      canvas: '#F6F6F4',
      surface: '#EAEAE6',
      elevated: '#FFFFFF',
      text: '#141517',
      muted: '#5A5D63',
      border: 'rgba(20, 21, 23, 0.12)',
      accent: '#2E343D',
      accentHover: '#424A57',
      accentSoft: 'rgba(46, 52, 61, 0.1)',
      accentText: '#1E2329',
    },
  },

  // --- 5 Special Skins (Tablero + Piezas coordinadas) ---
  pixel_8bit: {
    id: 'pixel_8bit',
    name: 'Retro 8-Bits',
    subtitle: 'Skin Especial · Consola Pixel Art',
    lightSquare: '#D7E894',
    darkSquare: '#527F39',
    frameBg: '#1D2B19',
    frameBorder: '#8BAC0F',
    coordColor: '#C4D975',
    highlightSelected: 'rgba(155, 188, 15, 0.55)',
    highlightLastMove: 'rgba(155, 188, 15, 0.28)',
    accentHex: '#8BAC0F',
    boardPattern: 'pixel',
    isSpecialSkin: true,
    darkUi: {
      canvas: '#101610',
      surface: '#172117',
      elevated: '#202E1F',
      text: '#EBF5D8',
      muted: '#9AB388',
      border: 'rgba(139, 172, 15, 0.24)',
      accent: '#638C1C',
      accentHover: '#77A626',
      accentSoft: 'rgba(139, 172, 15, 0.18)',
      accentText: '#B7DE54',
    },
    lightUi: {
      canvas: '#F2F6E4',
      surface: '#E4ECCB',
      elevated: '#FBFEF2',
      text: '#162210',
      muted: '#4D5E41',
      border: 'rgba(22, 34, 16, 0.16)',
      accent: '#4F7714',
      accentHover: '#5F8E1A',
      accentSoft: 'rgba(79, 119, 20, 0.13)',
      accentText: '#3F630D',
    },
  },
  blueprint_cyan: {
    id: 'blueprint_cyan',
    name: 'Cianotipia Orbital',
    subtitle: 'Skin Especial · Plano CAD & Cotas',
    lightSquare: '#16528A',
    darkSquare: '#0A2E54',
    frameBg: '#07182C',
    frameBorder: '#38BDF8',
    coordColor: '#A5E3FF',
    highlightSelected: 'rgba(56, 189, 248, 0.45)',
    highlightLastMove: 'rgba(56, 189, 248, 0.24)',
    accentHex: '#38BDF8',
    boardPattern: 'blueprint',
    isSpecialSkin: true,
    darkUi: {
      canvas: '#071423',
      surface: '#0C1F35',
      elevated: '#122B47',
      text: '#E8F6FF',
      muted: '#8BB3D6',
      border: 'rgba(56, 189, 248, 0.2)',
      accent: '#1C7ED6',
      accentHover: '#339AF0',
      accentSoft: 'rgba(56, 189, 248, 0.17)',
      accentText: '#74D3FC',
    },
    lightUi: {
      canvas: '#ECF5FC',
      surface: '#DCEBF8',
      elevated: '#FFFFFF',
      text: '#0C253F',
      muted: '#45688B',
      border: 'rgba(12, 37, 63, 0.14)',
      accent: '#1565C0',
      accentHover: '#1E78DE',
      accentSoft: 'rgba(21, 101, 192, 0.12)',
      accentText: '#0E4E96',
    },
  },
  imperial_jade: {
    id: 'imperial_jade',
    name: 'Jade y Kintsugi',
    subtitle: 'Skin Especial · Laca & Vetas de Oro',
    lightSquare: '#F0ECE0',
    darkSquare: '#155B4B',
    frameBg: '#0C261F',
    frameBorder: '#E5BC42',
    coordColor: '#F3D678',
    highlightSelected: 'rgba(229, 188, 66, 0.48)',
    highlightLastMove: 'rgba(229, 188, 66, 0.24)',
    accentHex: '#E5BC42',
    boardPattern: 'jade',
    isSpecialSkin: true,
    darkUi: {
      canvas: '#0C1814',
      surface: '#13241F',
      elevated: '#1A312A',
      text: '#F5F2E8',
      muted: '#9CB8AE',
      border: 'rgba(229, 188, 66, 0.24)',
      accent: '#B58E22',
      accentHover: '#CCA22D',
      accentSoft: 'rgba(229, 188, 66, 0.18)',
      accentText: '#F0CF69',
    },
    lightUi: {
      canvas: '#F6F4EC',
      surface: '#EAE6D8',
      elevated: '#FFFFFF',
      text: '#132721',
      muted: '#4A685F',
      border: 'rgba(19, 39, 33, 0.13)',
      accent: '#8D6E14',
      accentHover: '#A6821A',
      accentSoft: 'rgba(141, 110, 20, 0.12)',
      accentText: '#755A0E',
    },
  },
  parchment_ink: {
    id: 'parchment_ink',
    name: 'Códice Alquímico',
    subtitle: 'Skin Especial · Vitela, Tinta & Lacres',
    lightSquare: '#ECDAB8',
    darkSquare: '#764729',
    frameBg: '#25150C',
    frameBorder: '#C23B2B',
    coordColor: '#E8CCA2',
    highlightSelected: 'rgba(194, 59, 43, 0.42)',
    highlightLastMove: 'rgba(217, 148, 68, 0.28)',
    accentHex: '#D97736',
    boardPattern: 'parchment',
    isSpecialSkin: true,
    darkUi: {
      canvas: '#18110B',
      surface: '#231911',
      elevated: '#2E2218',
      text: '#F5EADA',
      muted: '#BCA68C',
      border: 'rgba(223, 197, 160, 0.15)',
      accent: '#B34B2B',
      accentHover: '#CB5936',
      accentSoft: 'rgba(198, 125, 58, 0.18)',
      accentText: '#EE9B60',
    },
    lightUi: {
      canvas: '#F9F2E6',
      surface: '#EFE3CE',
      elevated: '#FFFDF8',
      text: '#291A0F',
      muted: '#6E5643',
      border: 'rgba(41, 26, 15, 0.14)',
      accent: '#9C3B22',
      accentHover: '#B4472B',
      accentSoft: 'rgba(156, 59, 34, 0.12)',
      accentText: '#822F19',
    },
  },
  cyber_circuit: {
    id: 'cyber_circuit',
    name: 'Silicio Cuántico',
    subtitle: 'Skin Especial · Matriz PCB & Cobre',
    lightSquare: '#233645',
    darkSquare: '#0E1821',
    frameBg: '#070C11',
    frameBorder: '#2DD4BF',
    coordColor: '#5EEAD4',
    highlightSelected: 'rgba(45, 212, 191, 0.42)',
    highlightLastMove: 'rgba(245, 158, 11, 0.22)',
    accentHex: '#2DD4BF',
    boardPattern: 'circuit',
    isSpecialSkin: true,
    darkUi: {
      canvas: '#0A0F14',
      surface: '#111921',
      elevated: '#18242F',
      text: '#E6F4F1',
      muted: '#8AA4B0',
      border: 'rgba(45, 212, 191, 0.2)',
      accent: '#0F9D8A',
      accentHover: '#14B8A2',
      accentSoft: 'rgba(45, 212, 191, 0.16)',
      accentText: '#5EEAD4',
    },
    lightUi: {
      canvas: '#EEF5F5',
      surface: '#E0ECEC',
      elevated: '#FFFFFF',
      text: '#102026',
      muted: '#4B656F',
      border: 'rgba(16, 32, 38, 0.13)',
      accent: '#0D7D6E',
      accentHover: '#109482',
      accentSoft: 'rgba(13, 125, 110, 0.12)',
      accentText: '#096357',
    },
  },
};

export function applyThemeCssVars(themeId: BoardThemeId, isDark: boolean) {
  if (typeof document === 'undefined') return;
  const theme = BOARD_THEMES[themeId] || BOARD_THEMES.slate_walnut;
  const mode = isDark ? theme.darkUi : theme.lightUi;
  const root = document.documentElement;
  root.classList.toggle('dark', isDark);
  root.style.setProperty('--bg-canvas', mode.canvas);
  root.style.setProperty('--bg-surface', mode.surface);
  root.style.setProperty('--bg-elevated', mode.elevated);
  root.style.setProperty('--text-primary', mode.text);
  root.style.setProperty('--text-muted', mode.muted);
  root.style.setProperty('--border-subtle', mode.border);
  root.style.setProperty('--accent-primary', mode.accent);
  root.style.setProperty('--accent-hover', mode.accentHover);
  root.style.setProperty('--accent-soft', mode.accentSoft);
  root.style.setProperty('--accent-text', mode.accentText);
  root.style.setProperty('--accent-amber', mode.accent);
}

export interface PieceStyleInfo {
  id: PieceStyleId;
  name: string;
  description: string;
}

export const PIECE_STYLES: PieceStyleInfo[] = [
  { id: 'staunton', name: 'Staunton Clásico', description: 'Siluetas torneadas equilibradas con contraste cálido.' },
  { id: 'geometric', name: 'Geométrico Minimal', description: 'Líneas arquitectónicas puras y formas Bauhaus.' },
  { id: 'engraved', name: 'Medallón Grabado', description: 'Fichas circulares con grabado fino de estudio.' },
  { id: 'tactical', name: 'Táctico Plano', description: 'Trazo sólido de alta legibilidad para tableros grandes.' },
  { id: 'pixel_8bit', name: 'Pixel Art 8-Bits', description: 'Sprites retro en cuadrícula pixelada de alta nitidez.' },
  { id: 'blueprint', name: 'Cianotipia CAD', description: 'Retícula orbital, cotas de dibujo técnico y nodos de vértice.' },
  { id: 'jade_gold', name: 'Jade y Kintsugi', description: 'Porcelana y jade esculpido con grietas reparadas en oro 24k.' },
  { id: 'ink_woodcut', name: 'Códice Alquímico', description: 'Xilografía rayada con halo celestial y lacre carmesí.' },
  { id: 'circuit', name: 'Silicio Cuántico', description: 'Escudo hexagonal con buses de cobre y pines de soldadura.' },
];

export interface SpecialSkinInfo {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  accentHex: string;
  lightSquare: string;
  darkSquare: string;
}

export const SPECIAL_SKINS: SpecialSkinInfo[] = [
  {
    id: 'skin_8bit',
    name: 'Retro 8-Bits',
    subtitle: 'Tablero Consola + Piezas Pixel Art',
    description: 'Estética arcade de 8 bits con sprites pixelados en cada pieza y casillas con bisel retro.',
    themeId: 'pixel_8bit',
    pieceStyle: 'pixel_8bit',
    accentHex: '#8BAC0F',
    lightSquare: '#D7E894',
    darkSquare: '#527F39',
  },
  {
    id: 'skin_blueprint',
    name: 'Cianotipia Orbital',
    subtitle: 'Plano CAD + Piezas con Cotas',
    description: 'Retícula de ingeniería con miras de compás y piezas en proyección vectorial CAD.',
    themeId: 'blueprint_cyan',
    pieceStyle: 'blueprint',
    accentHex: '#38BDF8',
    lightSquare: '#16528A',
    darkSquare: '#0A2E54',
  },
  {
    id: 'skin_jade',
    name: 'Jade y Kintsugi',
    subtitle: 'Vetas de Oro + Porcelana Imperial',
    description: 'Casillas en jade y porcelana con vetas Kintsugi y piezas selladas en oro.',
    themeId: 'imperial_jade',
    pieceStyle: 'jade_gold',
    accentHex: '#E5BC42',
    lightSquare: '#F0ECE0',
    darkSquare: '#155B4B',
  },
  {
    id: 'skin_parchment',
    name: 'Códice Alquímico',
    subtitle: 'Vitela, Tinta & Lacres Carmesí',
    description: 'Manuscrito iluminado con sellos astrales y grabados xilográficos con halo.',
    themeId: 'parchment_ink',
    pieceStyle: 'ink_woodcut',
    accentHex: '#D97736',
    lightSquare: '#ECDAB8',
    darkSquare: '#764729',
  },
  {
    id: 'skin_circuit',
    name: 'Silicio Cuántico',
    subtitle: 'Matriz PCB + Piezas Hexagonales',
    description: 'Placa táctica con microvías doradas y piezas encapsuladas en chips hexagonales.',
    themeId: 'cyber_circuit',
    pieceStyle: 'circuit',
    accentHex: '#2DD4BF',
    lightSquare: '#233645',
    darkSquare: '#0E1821',
  },
];


export interface SpecialTileMeta {
  type: string;
  name: string;
  shortLabel: string;
  description: string;
  badgeColor: string;
  bgTint: string;
}

export const SPECIAL_TILE_META: Record<string, SpecialTileMeta> = {
  normal: {
    type: 'normal',
    name: 'Normal',
    shortLabel: '',
    description: 'Casilla estándar sin efectos adicionales.',
    badgeColor: '',
    bgTint: '',
  },
  void: {
    type: 'void',
    name: 'Abismo (Bloqueo)',
    shortLabel: '×',
    description: 'Casilla intransitable. Detiene deslizamientos y no permite aterrizar.',
    badgeColor: '#64748B',
    bgTint: 'rgba(10, 12, 16, 0.88)',
  },
  portal: {
    type: 'portal',
    name: 'Portal Enlazado',
    shortLabel: '◎',
    description: 'Teletransporta instantáneamente la pieza al portal emparejado si está libre.',
    badgeColor: '#38BDF8',
    bgTint: 'rgba(56, 189, 248, 0.25)',
  },
  ice: {
    type: 'ice',
    name: 'Hielo Deslizante',
    shortLabel: '❄',
    description: 'Al aterrizar sin capturar, la pieza se desliza 1 casilla extra en su dirección.',
    badgeColor: '#67E8F9',
    bgTint: 'rgba(103, 232, 249, 0.25)',
  },
  boost: {
    type: 'boost',
    name: 'Impulsor',
    shortLabel: '▲',
    description: 'Otorga un salto ortogonal de 2 casillas adicional desde esta posición.',
    badgeColor: '#F59E0B',
    bgTint: 'rgba(245, 158, 11, 0.25)',
  },
  trap: {
    type: 'trap',
    name: 'Trampa Táctica',
    shortLabel: '✦',
    description: 'Elimina o consume el escudo de piezas no reales que aterricen encima.',
    badgeColor: '#EF4444',
    bgTint: 'rgba(239, 68, 68, 0.25)',
  },
  sanctuary: {
    type: 'sanctuary',
    name: 'Santuario',
    shortLabel: '◈',
    description: 'La pieza ubicada aquí es inmune a capturas y disparos.',
    badgeColor: '#10B981',
    bgTint: 'rgba(16, 185, 129, 0.25)',
  },
  hill: {
    type: 'hill',
    name: 'Colina del Rey',
    shortLabel: '♛',
    description: 'Objetivo central: llevar el Rey aquí otorga victoria inmediata en modo Colina.',
    badgeColor: '#FBBF24',
    bgTint: 'rgba(251, 191, 36, 0.28)',
  },
  heal: {
    type: 'heal',
    name: 'Forja de Escudo',
    shortLabel: '⛨',
    description: 'Concede 1 carga de escudo protector si la pieza no tenía ninguno.',
    badgeColor: '#A78BFA',
    bgTint: 'rgba(167, 139, 250, 0.24)',
  },
};
