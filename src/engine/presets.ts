import { compileBlocksToJs } from './jsSandbox';
import type {
  AbilityId,
  AfterCaptureEffectId,
  BoardPiecePlacement,
  MovementBlock,
  PieceDefinition,
  PieceGlyph,
  SpecialAbilityBlockId,
  SpecialTile,
  VariantDefinition,
} from './types';

export interface MovementPreset {
  id: string;
  name: string;
  category: 'Clásico' | 'Saltadores' | 'Híbridos' | 'Especiales';
  description: string;
  block: Omit<MovementBlock, 'id'>;
  suggestedValue: number;
}

export interface AbilityCatalogItem {
  id: AbilityId;
  name: string;
  category: 'Ofensiva' | 'Control' | 'Defensa' | 'Táctica';
  description: string;
  powerBonus: number;
}

export interface AfterCaptureOption {
  id: AfterCaptureEffectId;
  name: string;
  category: 'Daño' | 'Supervivencia' | 'Control' | 'Invocación';
  description: string;
  supportsRadius?: boolean;
  supportsDuration?: boolean;
  supportsTarget?: boolean;
  supportsSpawnPiece?: boolean;
  supportsTileType?: boolean;
  supportsValueLimit?: boolean;
  powerBonus: number;
}

export interface SpecialAbilityOption {
  id: SpecialAbilityBlockId;
  name: string;
  category: 'Movilidad' | 'Ataque' | 'Defensa' | 'Soporte';
  description: string;
  supportsRange?: boolean;
  supportsDuration?: boolean;
  supportsDirections?: boolean;
  supportsSpawnPiece?: boolean;
  powerBonus: number;
}

export const AFTER_CAPTURE_CATALOG: AfterCaptureOption[] = [
  {
    id: 'explode_area',
    name: 'Explosión en Área',
    category: 'Daño',
    description: 'Detona en un radio configurable alrededor del impacto destruyendo piezas o rompiendo escudos.',
    supportsRadius: true,
    supportsTarget: true,
    powerBonus: 190,
  },
  {
    id: 'convert_captured',
    name: 'Reclutar Capturada',
    category: 'Invocación',
    description: 'Convierte la pieza enemiga capturada en aliada si su valor no supera el límite elegido.',
    supportsValueLimit: true,
    powerBonus: 220,
  },
  {
    id: 'gain_shield',
    name: 'Escudo Vampírico',
    category: 'Supervivencia',
    description: 'Otorga cargas adicionales de escudo protector cada vez que captura a un enemigo.',
    supportsDuration: true,
    powerBonus: 150,
  },
  {
    id: 'extra_turn',
    name: 'Frenesí (Turno Extra)',
    category: 'Daño',
    description: 'Concede un turno adicional inmediato tras realizar una captura (1 vez por pieza).',
    powerBonus: 240,
  },
  {
    id: 'freeze_neighbors',
    name: 'Estallido Glacial',
    category: 'Control',
    description: 'Congela durante los turnos elegidos a los enemigos situados dentro del radio de impacto.',
    supportsRadius: true,
    supportsDuration: true,
    powerBonus: 165,
  },
  {
    id: 'seismic_push',
    name: 'Onda Sísmica al Comer',
    category: 'Control',
    description: 'Empuja hacia atrás a los enemigos cercanos al punto de captura (salvo anclados o reyes).',
    supportsRadius: true,
    powerBonus: 130,
  },
  {
    id: 'morph_captured',
    name: 'Mimetismo / Evolución',
    category: 'Supervivencia',
    description: 'Transforma esta pieza en la forma capturada o en una pieza superior configurada.',
    supportsSpawnPiece: true,
    powerBonus: 170,
  },
  {
    id: 'heal_allies',
    name: 'Bendición a Aliados',
    category: 'Supervivencia',
    description: 'Repara congelamiento y concede +1 escudo a los aliados dentro del radio tras comer.',
    supportsRadius: true,
    powerBonus: 145,
  },
  {
    id: 'lay_trap',
    name: 'Sembrar Casilla Táctica',
    category: 'Control',
    description: 'Deja una Trampa o Hielo en la casilla de origen desde donde ejecutó la captura.',
    supportsTileType: true,
    powerBonus: 120,
  },
  {
    id: 'summon_ally',
    name: 'Invocar Refuerzo en Origen',
    category: 'Invocación',
    description: 'Despliega un peón o pieza aliada elegida en la casilla de origen tras capturar.',
    supportsSpawnPiece: true,
    powerBonus: 195,
  },
  {
    id: 'retreat_origin',
    name: 'Golpe y Retirada Segura',
    category: 'Supervivencia',
    description: 'Elimina al objetivo y regresa automáticamente a su casilla de origen sin exponerse.',
    powerBonus: 185,
  },
  {
    id: 'scorch_void',
    name: 'Calcinar Origen en Abismo',
    category: 'Control',
    description: 'Convierte la casilla que abandona en un Abismo infranqueable tras comer una pieza.',
    powerBonus: 115,
  },
  {
    id: 'ricochet_leap',
    name: 'Rebote Táctico',
    category: 'Control',
    description: 'Salta automáticamente a una casilla libre cercana segura dentro del radio elegido.',
    supportsRadius: true,
    powerBonus: 135,
  },
  {
    id: 'stockpile_reserve',
    name: 'Cosecha de Reserva',
    category: 'Invocación',
    description: 'Guarda la pieza capturada o un refuerzo en tu reserva desplegable tras comer.',
    supportsSpawnPiece: true,
    powerBonus: 160,
  },
  {
    id: 'strip_shields',
    name: 'Rompeescudos en Área',
    category: 'Daño',
    description: 'Disipa escudos de enemigos cercanos dentro del radio de choque tras capturar.',
    supportsRadius: true,
    supportsDuration: true,
    powerBonus: 125,
  },
  {
    id: 'sanctify_square',
    name: 'Consagrar Casilla de Impacto',
    category: 'Supervivencia',
    description: 'Convierte la casilla de destino en Santuario o Forja de Escudo permanente.',
    supportsTileType: true,
    powerBonus: 155,
  },
];

export const SPECIAL_ABILITY_BLOCK_CATALOG: SpecialAbilityOption[] = [
  {
    id: 'phase_allies',
    name: 'Paso Etéreo (Atraviesa Aliados)',
    category: 'Movilidad',
    description: 'Permite deslizarse a través de piezas aliadas propias sin quedar bloqueado.',
    powerBonus: 130,
  },
  {
    id: 'shield_armor',
    name: 'Blindaje Inicial Configurable',
    category: 'Defensa',
    description: 'Inicia la partida con 1 a 3 cargas de escudo que absorben capturas o trampas.',
    supportsDuration: true,
    powerBonus: 170,
  },
  {
    id: 'ranged_shot',
    name: 'Artillería a Distancia',
    category: 'Ataque',
    description: 'Permite disparar y eliminar objetivos enemigos sin moverse de la casilla.',
    supportsRange: true,
    supportsDirections: true,
    powerBonus: 250,
  },
  {
    id: 'swap_ally',
    name: 'Transposición Táctica',
    category: 'Movilidad',
    description: 'Intercambia lugar instantáneamente con un aliado dentro del alcance configurado.',
    supportsRange: true,
    powerBonus: 115,
  },
  {
    id: 'summon_pawn',
    name: 'Invocador en Marcha Larga',
    category: 'Soporte',
    description: 'Deja un peón o refuerzo elegido en su casilla inicial la primera vez que avanza >=2.',
    supportsSpawnPiece: true,
    powerBonus: 150,
  },
  {
    id: 'bodyguard_aura',
    name: 'Aura de Guardaespaldas',
    category: 'Soporte',
    description: 'Al terminar cualquier movimiento, otorga escudo a los aliados adyacentes sin escudo.',
    powerBonus: 180,
  },
  {
    id: 'terrain_adapt',
    name: 'Camaleón de Casilla Especial',
    category: 'Movilidad',
    description: 'Cuando parte desde cualquier casilla especial, gana salto de Caballo adicional.',
    powerBonus: 130,
  },
  {
    id: 'phase_walls',
    name: 'Paso Fantasma sobre Abismos',
    category: 'Movilidad',
    description: 'Sus deslizamientos ignoran casillas de Abismo (void) cruzando al otro lado.',
    powerBonus: 140,
  },
  {
    id: 'haste_allies',
    name: 'Pulso Descongelante de Impulso',
    category: 'Soporte',
    description: 'Libera instantáneamente del congelamiento a los aliados adyacentes al finalizar su jugada.',
    powerBonus: 120,
  },
  {
    id: 'thorns_retaliate',
    name: 'Espinas Glaciales (Represalia)',
    category: 'Defensa',
    description: 'Cualquier atacante que la golpee o capture queda congelado los turnos configurados.',
    supportsDuration: true,
    powerBonus: 160,
  },
  {
    id: 'anchor_immune',
    name: 'Ancla Inmune a Terreno',
    category: 'Defensa',
    description: 'Inmune a resbalones de hielo, trampas mortales y empujes sísmicos enemigos.',
    powerBonus: 125,
  },
  {
    id: 'sanctuary_warp',
    name: 'Vínculo con Santuarios',
    category: 'Movilidad',
    description: 'Permite teletransportarse directamente a cualquier casilla Santuario o Forja desocupada.',
    powerBonus: 165,
  },
  {
    id: 'trample_enemies',
    name: 'Embestida sobre Enemigos',
    category: 'Ataque',
    description: 'Carga en línea recta pudiendo saltar 1 enemigo y seguir avanzando detrás.',
    supportsRange: true,
    powerBonus: 190,
  },
  {
    id: 'phoenix_rebirth',
    name: 'Renacimiento del Fénix',
    category: 'Defensa',
    description: 'La primera vez que es capturada, reaparece automáticamente en tu zona de inicio.',
    powerBonus: 230,
  },
  {
    id: 'shadow_cloak',
    name: 'Manto de Sombra Anti-Distancia',
    category: 'Defensa',
    description: 'No puede ser alcanzada por disparos a distancia desde más de 2 casillas.',
    powerBonus: 110,
  },
  {
    id: 'twin_boost',
    name: 'Vínculo de Gemelos',
    category: 'Soporte',
    description: 'Cuando tiene al lado otro aliado idéntico, gana pasos cortos en las 8 direcciones.',
    powerBonus: 115,
  },
];

export const MOVEMENT_PRESETS: MovementPreset[] = [
  {
    id: 'slide_orthogonal',
    name: 'Deslizamiento Ortogonal (Torre)',
    category: 'Clásico',
    description: 'Avanza cualquier distancia en línea recta horizontal o vertical.',
    block: { kind: 'slide', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Torre Ortogonal' },
    suggestedValue: 500,
  },
  {
    id: 'slide_diagonal',
    name: 'Deslizamiento Diagonal (Alfil)',
    category: 'Clásico',
    description: 'Se desliza cualquier número de casillas en diagonal.',
    block: { kind: 'slide', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Alfil Diagonal' },
    suggestedValue: 330,
  },
  {
    id: 'slide_omni',
    name: 'Deslizamiento Omnidireccional (Dama)',
    category: 'Clásico',
    description: 'Combina desplazamiento recto y diagonal sin límite de alcance.',
    block: { kind: 'slide', directions: 'omnidirectional', maxRange: 0, condition: 'always', label: 'Dama Completa' },
    suggestedValue: 900,
  },
  {
    id: 'step_king',
    name: 'Paso Real (1 Casilla)',
    category: 'Clásico',
    description: 'Se mueve exactamente 1 casilla en las 8 direcciones.',
    block: { kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Paso Real' },
    suggestedValue: 250,
  },
  {
    id: 'pawn_march',
    name: 'Marcha de Peón Clásico',
    category: 'Clásico',
    description: 'Avanza 1 (o 2 al inicio) y captura en diagonal hacia adelante.',
    block: { kind: 'pawn_march', directions: 'forward', maxRange: 1, condition: 'always', label: 'Peón Clásico' },
    suggestedValue: 100,
  },
  {
    id: 'leap_knight',
    name: 'Salto de Caballo (2,1)',
    category: 'Saltadores',
    description: 'Salta en L (2+1) ignorando cualquier pieza intermedia.',
    block: { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto L (2,1)' },
    suggestedValue: 320,
  },
  {
    id: 'leap_camel',
    name: 'Salto de Camello (3,1)',
    category: 'Saltadores',
    description: 'Salto largo en L extendida (3 casillas y 1 lateral). Mantiene el color.',
    block: { kind: 'leap', directions: 'camel_31', maxRange: 1, condition: 'always', label: 'Salto Camello (3,1)' },
    suggestedValue: 290,
  },
  {
    id: 'leap_zebra',
    name: 'Salto de Cebra (3,2)',
    category: 'Saltadores',
    description: 'Salto asimétrico amplio de 3x2 por encima de obstáculos.',
    block: { kind: 'leap', directions: 'zebra_32', maxRange: 1, condition: 'always', label: 'Salto Cebra (3,2)' },
    suggestedValue: 280,
  },
  {
    id: 'leap_giraffe',
    name: 'Salto de Jirafa (4,1)',
    category: 'Saltadores',
    description: 'Salto de gran alcance (4x1), ideal para tableros grandes 10x10 o 12x12.',
    block: { kind: 'leap', directions: 'giraffe_41', maxRange: 1, condition: 'always', label: 'Salto Jirafa (4,1)' },
    suggestedValue: 270,
  },
  {
    id: 'nightrider_leap',
    name: 'Jinete Nocturno (Nightrider)',
    category: 'Híbridos',
    description: 'Encadena múltiples saltos de caballo en la misma dirección.',
    block: { kind: 'nightrider', directions: 'knight_l', maxRange: 0, condition: 'always', label: 'Jinete Nocturno' },
    suggestedValue: 550,
  },
  {
    id: 'cannon_xiangqi',
    name: 'Cañón (Salto para Capturar)',
    category: 'Híbridos',
    description: 'Se desliza ortogonalmente en vacío, pero requiere saltar sobre 1 pieza para capturar.',
    block: { kind: 'cannon_hop', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Cañón Xiangqi' },
    suggestedValue: 480,
  },
  {
    id: 'grasshopper_omni',
    name: 'Saltamontes (Grasshopper)',
    category: 'Híbridos',
    description: 'Se desliza hasta encontrar cualquier pieza y aterriza justo en la casilla siguiente.',
    block: { kind: 'grasshopper', directions: 'omnidirectional', maxRange: 0, condition: 'always', label: 'Saltamontes' },
    suggestedValue: 360,
  },
  {
    id: 'berolina_pawn',
    name: 'Peón Berolina (Invertido)',
    category: 'Híbridos',
    description: 'Avanza en diagonal hacia adelante y captura en línea recta frontal.',
    block: { kind: 'berolina', directions: 'forward_diagonal', maxRange: 1, condition: 'always', label: 'Peón Berolina' },
    suggestedValue: 130,
  },
  {
    id: 'short_rook_2',
    name: 'Torre Corta (Alcance 2)',
    category: 'Especiales',
    description: 'Deslizamiento ortogonal limitado a un máximo de 2 casillas.',
    block: { kind: 'slide', directions: 'orthogonal', maxRange: 2, condition: 'always', label: 'Torre Corta (2)' },
    suggestedValue: 260,
  },
  {
    id: 'short_bishop_3',
    name: 'Alfil Táctico (Alcance 3)',
    category: 'Especiales',
    description: 'Deslizamiento diagonal con alcance máximo de 3 casillas.',
    block: { kind: 'slide', directions: 'diagonal', maxRange: 3, condition: 'always', label: 'Alfil Táctico (3)' },
    suggestedValue: 270,
  },
  {
    id: 'lancer_forward',
    name: 'Lancero Frontal',
    category: 'Especiales',
    description: 'Carga recta ilimitada hacia adelante y retrocede 1 paso diagonal.',
    block: { kind: 'slide', directions: 'forward', maxRange: 0, condition: 'always', label: 'Carga Frontal' },
    suggestedValue: 240,
  },
  {
    id: 'ranged_sniper',
    name: 'Francotirador (Disparo a Distancia)',
    category: 'Especiales',
    description: 'Elimina enemigos a hasta 3 casillas ortogonales sin moverse de su sitio.',
    block: { kind: 'ranged_strike', directions: 'orthogonal', maxRange: 3, condition: 'always', label: 'Disparo Ortogonal (3)' },
    suggestedValue: 350,
  },
  {
    id: 'swap_tactical',
    name: 'Transposición Táctica',
    category: 'Especiales',
    description: 'Intercambia su posición con una pieza aliada a hasta 2 casillas.',
    block: { kind: 'swap_ally', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Intercambio Aliado' },
    suggestedValue: 150,
  },
  // --- 10 Nuevas Configuraciones de Movimiento ---
  {
    id: 'crab_lateral',
    name: 'Cangrejo Lateral (Alcance 2)',
    category: 'Especiales',
    description: 'Se desliza horizontalmente hasta 2 casillas por los flancos.',
    block: { kind: 'slide', directions: 'sideways', maxRange: 2, condition: 'always', label: 'Deslizamiento Lateral (2)' },
    suggestedValue: 210,
  },
  {
    id: 'sniper_diagonal',
    name: 'Arquero Diagonal (Disparo 3)',
    category: 'Especiales',
    description: 'Dispara a distancia en diagonal hasta 3 casillas sin moverse de su sitio.',
    block: { kind: 'ranged_strike', directions: 'diagonal', maxRange: 3, condition: 'always', label: 'Disparo Diagonal (3)' },
    suggestedValue: 370,
  },
  {
    id: 'grasshopper_diagonal',
    name: 'Saltamontes Diagonal',
    category: 'Híbridos',
    description: 'Salta por diagonales aterrizando justo detrás de la primera pieza encontrada.',
    block: { kind: 'grasshopper', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Saltamontes Diagonal' },
    suggestedValue: 300,
  },
  {
    id: 'cannon_diagonal',
    name: 'Mortero Diagonal (Cañón)',
    category: 'Híbridos',
    description: 'Se desliza en vacío por diagonales y salta una pieza para capturar.',
    block: { kind: 'cannon_hop', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Mortero Diagonal' },
    suggestedValue: 410,
  },
  {
    id: 'shield_charge_first',
    name: 'Carga Inicial (Alcance 4)',
    category: 'Especiales',
    description: 'Solo en su primer movimiento puede lanzarse hacia adelante hasta 4 casillas.',
    block: { kind: 'slide', directions: 'forward', maxRange: 4, condition: 'first_move_only', label: 'Carga Inicial (4)' },
    suggestedValue: 190,
  },
  {
    id: 'vanguard_retreat',
    name: 'Repliegue Táctico (Atrás 2)',
    category: 'Especiales',
    description: 'Permite retroceder hasta 2 casillas en línea recta para reagruparse.',
    block: { kind: 'slide', directions: 'backward', maxRange: 2, condition: 'always', label: 'Repliegue (2)' },
    suggestedValue: 175,
  },
  {
    id: 'leap_heroic_2',
    name: 'Salto Heroico (Radio 2)',
    category: 'Saltadores',
    description: 'Salta directamente 2 casillas en cualquiera de las 8 direcciones ignorando obstáculos.',
    block: { kind: 'leap', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Salto Radio 2' },
    suggestedValue: 430,
  },
  {
    id: 'nightrider_limited',
    name: 'Corcel Sombrío (2 Saltos L)',
    category: 'Saltadores',
    description: 'Encadena hasta 2 saltos de caballo seguidos en una misma dirección.',
    block: { kind: 'nightrider', directions: 'knight_l', maxRange: 2, condition: 'always', label: 'Doble Salto L' },
    suggestedValue: 490,
  },
  {
    id: 'special_tile_surge',
    name: 'Pulso Rúnico (Casilla Especial)',
    category: 'Híbridos',
    description: 'Cuando parte desde una casilla especial, se desliza hasta 4 casillas en 8 direcciones.',
    block: { kind: 'slide', directions: 'omnidirectional', maxRange: 4, condition: 'on_special_tile', label: 'Pulso Rúnico (4)' },
    suggestedValue: 310,
  },
  {
    id: 'capture_lunge_ortho',
    name: 'Estocada Ortogonal (Solo Captura)',
    category: 'Especiales',
    description: 'Ataque recto exclusivo de captura de hasta 3 casillas; no mueve a casillas vacías.',
    block: { kind: 'slide', directions: 'orthogonal', maxRange: 3, condition: 'capture_only', label: 'Estocada (Solo Captura)' },
    suggestedValue: 260,
  },
  // --- 8 Nuevos Presets para Bloques Avanzados, Después de Comer y Habilidades Especiales ---
  {
    id: 'trample_charge_4',
    name: 'Embestida Arrolladora (Alcance 4)',
    category: 'Híbridos',
    description: 'Avanza ortogonalmente hasta 4 casillas pudiendo saltar 1 enemigo para atacar detrás.',
    block: { kind: 'trample', directions: 'orthogonal', maxRange: 4, condition: 'always', label: 'Embestida (4)' },
    suggestedValue: 410,
  },
  {
    id: 'crooked_zigzag',
    name: 'Alfil Zigzag (Crooked)',
    category: 'Híbridos',
    description: 'Avanza hacia el frente alternando diagonales izquierda-derecha en cada paso.',
    block: { kind: 'crooked_slide', directions: 'forward', maxRange: 4, condition: 'always', label: 'Zigzag Frontal (4)' },
    suggestedValue: 300,
  },
  {
    id: 'edge_runner_slide',
    name: 'Corredor de Bordes',
    category: 'Especiales',
    description: 'Cuando toca el borde exterior del tablero, gana deslizamiento rápido de hasta 6 casillas.',
    block: { kind: 'edge_slide', directions: 'orthogonal', maxRange: 6, condition: 'always', label: 'Deslizamiento en Borde (6)' },
    suggestedValue: 280,
  },
  {
    id: 'royal_escort_guard',
    name: 'Escolta Real (Radio 2 del Rey)',
    category: 'Especiales',
    description: 'Mientras permanezca a 2 casillas o menos del Rey aliado, obtiene paso en 8 direcciones.',
    block: { kind: 'royal_escort', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Escolta Real' },
    suggestedValue: 240,
  },
  {
    id: 'after_cap_vampire_shield',
    name: 'Después de Comer: Escudo Vampírico',
    category: 'Especiales',
    description: 'Bloque reactivo: cada captura otorga +1 escudo protector a esta pieza.',
    block: { kind: 'after_capture', directions: 'omnidirectional', maxRange: 1, condition: 'always', afterCaptureEffect: 'gain_shield', effectDuration: 1, label: 'Al Comer: +1 Escudo' },
    suggestedValue: 180,
  },
  {
    id: 'after_cap_frenzy_turn',
    name: 'Después de Comer: Turno Extra',
    category: 'Híbridos',
    description: 'Bloque reactivo: al capturar por primera vez concede una jugada extra inmediata.',
    block: { kind: 'after_capture', directions: 'omnidirectional', maxRange: 1, condition: 'always', afterCaptureEffect: 'extra_turn', label: 'Al Comer: Turno Extra' },
    suggestedValue: 260,
  },
  {
    id: 'special_phoenix_rebirth',
    name: 'Habilidad: Renacimiento Fénix',
    category: 'Especiales',
    description: 'Si esta pieza es capturada por primera vez, resucita en tu zona inicial.',
    block: { kind: 'special_ability', directions: 'omnidirectional', maxRange: 1, condition: 'always', specialAbilityEffect: 'phoenix_rebirth', label: 'Habilidad: Renacimiento' },
    suggestedValue: 250,
  },
  {
    id: 'special_sanctuary_warp',
    name: 'Habilidad: Salto a Santuarios',
    category: 'Especiales',
    description: 'Permite teletransportarse directamente a cualquier Santuario o Forja libre.',
    block: { kind: 'special_ability', directions: 'omnidirectional', maxRange: 0, condition: 'always', specialAbilityEffect: 'sanctuary_warp', label: 'Habilidad: Teletransporte Santuario' },
    suggestedValue: 210,
  },
];

export const ABILITY_CATALOG: AbilityCatalogItem[] = [
  {
    id: 'atomic_explode',
    name: 'Explosión Atómica',
    category: 'Ofensiva',
    description: 'Al capturar, destruye a todas las piezas no reales en un radio 3x3 alrededor del impacto.',
    powerBonus: 180,
  },
  {
    id: 'freeze_target',
    name: 'Toque Glacial',
    category: 'Control',
    description: 'Al desplazarse junto a enemigos, congela al adyacente más cercano durante 1 turno.',
    powerBonus: 140,
  },
  {
    id: 'freeze_aura',
    name: 'Aura de Escarcha',
    category: 'Control',
    description: 'Congela 1 turno a todas las piezas enemigas adyacentes al finalizar su movimiento.',
    powerBonus: 220,
  },
  {
    id: 'shield_armor',
    name: 'Escudo de Acero',
    category: 'Defensa',
    description: 'Inicia la partida con 1 carga de escudo que bloquea la primera captura recibida.',
    powerBonus: 160,
  },
  {
    id: 'push_back',
    name: 'Empuje Sísmico',
    category: 'Táctica',
    description: 'Al moverse sin capturar, empuja 1 casilla hacia atrás a las piezas enemigas adyacentes al destino.',
    powerBonus: 120,
  },
  {
    id: 'ranged_shot',
    name: 'Disparo a Distancia',
    category: 'Ofensiva',
    description: 'Puede eliminar enemigos en línea recta (hasta 3 casillas) sin abandonar su casilla.',
    powerBonus: 260,
  },
  {
    id: 'swap_ally',
    name: 'Transposición',
    category: 'Táctica',
    description: 'Permite intercambiar su posición con cualquier aliado cercano (radio 2).',
    powerBonus: 110,
  },
  {
    id: 'phase_allies',
    name: 'Paso Etéreo',
    category: 'Táctica',
    description: 'Sus deslizamientos atraviesan piezas aliadas sin detenerse.',
    powerBonus: 130,
  },
  {
    id: 'convert_enemy',
    name: 'Conversión Mental',
    category: 'Ofensiva',
    description: 'Al capturar una pieza menor (valor <= 300), la convierte en una pieza aliada en su casilla origen.',
    powerBonus: 240,
  },
  {
    id: 'summon_pawn',
    name: 'Invocador de Vanguardia',
    category: 'Táctica',
    description: 'Deja un peón aliado en la casilla de origen la primera vez que se mueve más de 2 casillas.',
    powerBonus: 150,
  },
];

function makePiece(
  id: string,
  name: string,
  code: string,
  glyph: PieceGlyph,
  baseValue: number,
  blocks: Omit<MovementBlock, 'id'>[],
  options?: {
    isRoyal?: boolean;
    abilities?: AbilityId[];
    presetIds?: string[];
    description?: string;
    canPromoteTo?: boolean;
  }
): PieceDefinition {
  const fullBlocks: MovementBlock[] = blocks.map((b, idx) => ({
    ...b,
    id: `${id}_b_${idx}`,
  }));
  const abilities = options?.abilities || [];
  const def: PieceDefinition = {
    id,
    name,
    code,
    glyph,
    isRoyal: options?.isRoyal ?? false,
    baseValue,
    description: options?.description || name,
    presetIds: options?.presetIds || [],
    blocks: fullBlocks,
    abilities,
    jsCode: '',
    useCustomJs: false,
    canPromoteTo: options?.canPromoteTo ?? false,
  };
  def.jsCode = compileBlocksToJs(def);
  return def;
}

export function createStandardPieceCatalog(): Record<string, PieceDefinition> {
  return {
    king: makePiece(
      'king',
      'Rey',
      'K',
      'king',
      20000,
      [{ kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Paso Real' }],
      { isRoyal: true, presetIds: ['step_king'], description: 'Pieza real. Si cae en jaque mate o es capturada, termina la partida.' }
    ),
    queen: makePiece(
      'queen',
      'Dama',
      'Q',
      'queen',
      900,
      [{ kind: 'slide', directions: 'omnidirectional', maxRange: 0, condition: 'always', label: 'Dama Completa' }],
      { canPromoteTo: true, presetIds: ['slide_omni'], description: 'Combina el movimiento de Torre y Alfil sin límite de alcance.' }
    ),
    rook: makePiece(
      'rook',
      'Torre',
      'R',
      'rook',
      500,
      [{ kind: 'slide', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Torre Ortogonal' }],
      { canPromoteTo: true, presetIds: ['slide_orthogonal'], description: 'Deslizamiento ortogonal ilimitado.' }
    ),
    bishop: makePiece(
      'bishop',
      'Alfil',
      'B',
      'bishop',
      330,
      [{ kind: 'slide', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Alfil Diagonal' }],
      { canPromoteTo: true, presetIds: ['slide_diagonal'], description: 'Deslizamiento diagonal ilimitado.' }
    ),
    knight: makePiece(
      'knight',
      'Caballo',
      'N',
      'knight',
      320,
      [{ kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto L (2,1)' }],
      { canPromoteTo: true, presetIds: ['leap_knight'], description: 'Salta en forma de L (2,1) sobre cualquier obstáculo.' }
    ),
    pawn: makePiece(
      'pawn',
      'Peón',
      'P',
      'pawn',
      100,
      [{ kind: 'pawn_march', directions: 'forward', maxRange: 1, condition: 'always', label: 'Peón Clásico' }],
      { presetIds: ['pawn_march'], description: 'Avanza hacia adelante, captura en diagonal y promociona al alcanzar la zona enemiga.' }
    ),
    archbishop: makePiece(
      'archbishop',
      'Arzobispo',
      'A',
      'archbishop',
      760,
      [
        { kind: 'slide', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Alfil Diagonal' },
        { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto Caballo' },
      ],
      { canPromoteTo: true, presetIds: ['slide_diagonal', 'leap_knight'], description: 'Híbrido clásico de Alfil y Caballo (Capablanca).' }
    ),
    chancellor: makePiece(
      'chancellor',
      'Canciller',
      'C',
      'chancellor',
      850,
      [
        { kind: 'slide', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Torre Ortogonal' },
        { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto Caballo' },
      ],
      { canPromoteTo: true, presetIds: ['slide_orthogonal', 'leap_knight'], description: 'Híbrido de Torre y Caballo.' }
    ),
    cannon: makePiece(
      'cannon',
      'Cañón',
      'X',
      'cannon',
      480,
      [{ kind: 'cannon_hop', directions: 'orthogonal', maxRange: 0, condition: 'always', label: 'Cañón Xiangqi' }],
      { canPromoteTo: true, presetIds: ['cannon_xiangqi'], description: 'Se desliza en vacío y salta exactamente una pieza para capturar.' }
    ),
    wizard: makePiece(
      'wizard',
      'Mago Glacial',
      'W',
      'wizard',
      560,
      [
        { kind: 'slide', directions: 'diagonal', maxRange: 3, condition: 'always', label: 'Alfil Táctico (3)' },
        { kind: 'leap', directions: 'camel_31', maxRange: 1, condition: 'always', label: 'Salto Camello' },
      ],
      { canPromoteTo: true, abilities: ['freeze_aura'], presetIds: ['short_bishop_3', 'leap_camel'], description: 'Salta como Camello y congela enemigos adyacentes al terminar su movimiento.' }
    ),
    dragon: makePiece(
      'dragon',
      'Dragón',
      'D',
      'dragon',
      980,
      [
        { kind: 'slide', directions: 'omnidirectional', maxRange: 4, condition: 'always', label: 'Vuelo (4)' },
        { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto L' },
      ],
      { canPromoteTo: true, abilities: ['atomic_explode'], description: 'Desplazamiento versátil y explosión atómica en sus capturas.' }
    ),
    sentinel: makePiece(
      'sentinel',
      'Centinela',
      'S',
      'sentinel',
      460,
      [
        { kind: 'slide', directions: 'orthogonal', maxRange: 2, condition: 'always', label: 'Torre Corta (2)' },
        { kind: 'step', directions: 'diagonal', maxRange: 1, condition: 'always', label: 'Paso Diagonal' },
      ],
      { abilities: ['shield_armor', 'push_back'], description: 'Blindado con 1 escudo y empuja enemigos cercanos tras moverse.' }
    ),
    assassin: makePiece(
      'assassin',
      'Asesino',
      'Z',
      'assassin',
      620,
      [
        { kind: 'nightrider', directions: 'knight_l', maxRange: 2, condition: 'always', label: 'Jinete Nocturno (2)' },
        { kind: 'ranged_strike', directions: 'diagonal', maxRange: 2, condition: 'always', label: 'Daga a Distancia' },
      ],
      { canPromoteTo: true, description: 'Encadena saltos de caballo y puede eliminar objetivos en diagonal a 2 casillas sin moverse.' }
    ),
    golem: makePiece(
      'golem',
      'Gólem',
      'G',
      'golem',
      540,
      [{ kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Paso Pesado' }],
      { abilities: ['shield_armor', 'push_back'], description: 'Unidad blindada que absorbe un golpe y repele a los atacantes.' }
    ),
    phoenix: makePiece(
      'phoenix',
      'Fénix',
      'F',
      'phoenix',
      780,
      [
        { kind: 'slide', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Alfil Completo' },
        { kind: 'swap_ally', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Transposición' },
      ],
      { canPromoteTo: true, abilities: ['swap_ally', 'phase_allies'], description: 'Atraviesa aliados en diagonal e intercambia posición con aliados cercanos.' }
    ),
    samurai: makePiece(
      'samurai',
      'Samurái',
      'M',
      'samurai',
      590,
      [
        { kind: 'slide', directions: 'forward_diagonal', maxRange: 3, condition: 'always', label: 'Corte Diagonal (3)' },
        { kind: 'slide', directions: 'orthogonal', maxRange: 2, condition: 'always', label: 'Avance Recto (2)' },
      ],
      { canPromoteTo: true, presetIds: ['short_rook_2'], description: 'Guerrero ágil de corto y medio alcance que presiona el centro.' }
    ),
    sniper: makePiece(
      'sniper',
      'Francotirador',
      'Y',
      'sniper',
      520,
      [
        { kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Paso Táctico' },
        { kind: 'ranged_strike', directions: 'orthogonal', maxRange: 3, condition: 'always', label: 'Disparo Ortogonal (3)' },
        { kind: 'ranged_strike', directions: 'diagonal', maxRange: 3, condition: 'always', label: 'Disparo Diagonal (3)' },
      ],
      { canPromoteTo: true, presetIds: ['ranged_sniper', 'sniper_diagonal'], description: 'Elimina enemigos a distancia sin abandonar su puesto.' }
    ),
    paladin: makePiece(
      'paladin',
      'Paladín',
      'L',
      'paladin',
      690,
      [
        { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto L (2,1)' },
        { kind: 'step', directions: 'omnidirectional', maxRange: 1, condition: 'always', label: 'Guardia Real' },
      ],
      { canPromoteTo: true, abilities: ['shield_armor'], presetIds: ['leap_knight', 'step_king'], description: 'Caballero acorazado que combina salto L, paso real y 1 escudo.' }
    ),
    pegasus: makePiece(
      'pegasus',
      'Pegaso',
      'E',
      'pegasus',
      610,
      [
        { kind: 'nightrider', directions: 'knight_l', maxRange: 2, condition: 'always', label: 'Doble Salto L' },
        { kind: 'step', directions: 'diagonal', maxRange: 1, condition: 'always', label: 'Paso Diagonal' },
      ],
      { canPromoteTo: true, presetIds: ['nightrider_limited'], description: 'Montura alada capaz de encadenar dos saltos de caballo en línea.' }
    ),
    hydra: makePiece(
      'hydra',
      'Hidra',
      'H',
      'hydra',
      720,
      [
        { kind: 'grasshopper', directions: 'omnidirectional', maxRange: 0, condition: 'always', label: 'Saltamontes Total' },
        { kind: 'slide', directions: 'orthogonal', maxRange: 2, condition: 'always', label: 'Torre Corta (2)' },
      ],
      { canPromoteTo: true, abilities: ['push_back'], presetIds: ['grasshopper_omni', 'short_rook_2'], description: 'Salta líneas completas y empuja rivales al desplazarse.' }
    ),
    necromancer: makePiece(
      'necromancer',
      'Nigromante',
      'O',
      'necromancer',
      640,
      [
        { kind: 'slide', directions: 'diagonal', maxRange: 3, condition: 'always', label: 'Alfil Táctico (3)' },
        { kind: 'leap', directions: 'zebra_32', maxRange: 1, condition: 'always', label: 'Salto Cebra' },
      ],
      { canPromoteTo: true, abilities: ['convert_enemy'], presetIds: ['short_bishop_3', 'leap_zebra'], description: 'Convierte piezas menores capturadas en aliados sobre su casilla de origen.' }
    ),
    titan: makePiece(
      'titan',
      'Titán',
      'T',
      'titan',
      820,
      [
        { kind: 'slide', directions: 'orthogonal', maxRange: 4, condition: 'always', label: 'Avance Pesado (4)' },
        { kind: 'leap', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Salto Radio 2' },
      ],
      { canPromoteTo: true, abilities: ['shield_armor', 'push_back'], presetIds: ['leap_heroic_2'], description: 'Coloso blindado con escudo capaz de saltar barreras de 2 casillas.' }
    ),
    jester: makePiece(
      'jester',
      'Bufón',
      'J',
      'jester',
      380,
      [
        { kind: 'berolina', directions: 'forward_diagonal', maxRange: 1, condition: 'always', label: 'Peón Berolina' },
        { kind: 'swap_ally', directions: 'omnidirectional', maxRange: 2, condition: 'always', label: 'Transposición' },
        { kind: 'leap', directions: 'camel_31', maxRange: 1, condition: 'always', label: 'Salto Camello' },
      ],
      { presetIds: ['berolina_pawn', 'swap_tactical', 'leap_camel'], description: 'Pieza impredecible con salto largo e intercambio táctico con aliados.' }
    ),
    monolith: makePiece(
      'monolith',
      'Monolito',
      'I',
      'monolith',
      490,
      [
        { kind: 'cannon_hop', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Mortero Diagonal' },
        { kind: 'slide', directions: 'omnidirectional', maxRange: 4, condition: 'on_special_tile', label: 'Pulso Rúnico' },
      ],
      { abilities: ['freeze_target'], presetIds: ['cannon_diagonal', 'special_tile_surge'], description: 'Dispara en diagonal por encima de obstáculos y se potencia sobre casillas especiales.' }
    ),
    griffin: makePiece(
      'griffin',
      'Grifo',
      'V',
      'griffin',
      740,
      [
        { kind: 'slide', directions: 'diagonal', maxRange: 0, condition: 'always', label: 'Alfil Completo' },
        { kind: 'slide', directions: 'sideways', maxRange: 2, condition: 'always', label: 'Cangrejo Lateral' },
        { kind: 'leap', directions: 'knight_l', maxRange: 1, condition: 'always', label: 'Salto L' },
      ],
      { canPromoteTo: true, presetIds: ['slide_diagonal', 'crab_lateral', 'leap_knight'], description: 'Guardián aéreo que domina diagonales, flancos y saltos L.' }
    ),
  };
}

function emptyBoard(height: number, width: number): (BoardPiecePlacement | null)[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => null));
}

function emptyTiles(height: number, width: number): (SpecialTile | null)[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => null));
}

function rankCoords(row: number, width: number): [number, number][] {
  return Array.from({ length: width }, (_, c) => [row, c]);
}

function placeBackRank(
  board: (BoardPiecePlacement | null)[][],
  row: number,
  color: 'w' | 'b',
  defs: string[]
) {
  defs.forEach((defId, c) => {
    if (c < board[0].length && defId) {
      board[row][c] = { defId, color };
    }
  });
}

function placePawnRank(board: (BoardPiecePlacement | null)[][], row: number, color: 'w' | 'b', defId = 'pawn') {
  for (let c = 0; c < board[0].length; c++) {
    board[row][c] = { defId, color };
  }
}

export function buildPresetVariants(): VariantDefinition[] {
  const catalog = createStandardPieceCatalog();
  const cloneCatalog = () => JSON.parse(JSON.stringify(catalog)) as Record<string, PieceDefinition>;

  // 1. Ajedrez Clásico 8x8
  const classicBoard = emptyBoard(8, 8);
  const classicBack = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];
  placeBackRank(classicBoard, 0, 'b', classicBack);
  placePawnRank(classicBoard, 1, 'b');
  placePawnRank(classicBoard, 6, 'w');
  placeBackRank(classicBoard, 7, 'w', classicBack);

  const classic: VariantDefinition = {
    id: 'preset_classic_8x8',
    title: 'Ajedrez Clásico 8×8',
    description: 'Reglas oficiales FIDE con enroque, captura al paso y promoción estándar.',
    category: 'Clásico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000001000,
    width: 8,
    height: 8,
    pieces: cloneCatalog(),
    initialBoard: classicBoard,
    specialTiles: emptyTiles(8, 8),
    startZones: { w: [...rankCoords(6, 8), ...rankCoords(7, 8)], b: [...rankCoords(0, 8), ...rankCoords(1, 8)] },
    promotionZones: { w: rankCoords(0, 8), b: rankCoords(7, 8), promotePool: ['queen', 'rook', 'bishop', 'knight'] },
    rules: { victoryMode: 'checkmate', allowCastling: true, allowEnPassant: true, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 2. Capablanca 10x8
  const capaBoard = emptyBoard(8, 10);
  const capaBack = ['rook', 'knight', 'archbishop', 'bishop', 'queen', 'king', 'bishop', 'chancellor', 'knight', 'rook'];
  placeBackRank(capaBoard, 0, 'b', capaBack);
  placePawnRank(capaBoard, 1, 'b');
  placePawnRank(capaBoard, 6, 'w');
  placeBackRank(capaBoard, 7, 'w', capaBack);

  const capablanca: VariantDefinition = {
    id: 'preset_capablanca_10x8',
    title: 'Capablanca 10×8',
    description: 'Tablero extendido de 10 columnas con el Arzobispo (Alfil+Caballo) y el Canciller (Torre+Caballo).',
    category: 'Histórico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000002000,
    width: 10,
    height: 8,
    pieces: cloneCatalog(),
    initialBoard: capaBoard,
    specialTiles: emptyTiles(8, 10),
    startZones: { w: [...rankCoords(6, 10), ...rankCoords(7, 10)], b: [...rankCoords(0, 10), ...rankCoords(1, 10)] },
    promotionZones: { w: rankCoords(0, 10), b: rankCoords(7, 10), promotePool: ['queen', 'chancellor', 'archbishop', 'rook'] },
    rules: { victoryMode: 'checkmate', allowCastling: true, allowEnPassant: true, allowDrops: false, maxTurns: 250, checksToWin: 3 },
  };

  // 3. Grieta de Portales 8x8
  const portalBoard = JSON.parse(JSON.stringify(classicBoard));
  const portalTiles = emptyTiles(8, 8);
  portalTiles[3][1] = { type: 'portal', pairId: 'A' };
  portalTiles[4][6] = { type: 'portal', pairId: 'A' };
  portalTiles[2][5] = { type: 'portal', pairId: 'B' };
  portalTiles[5][2] = { type: 'portal', pairId: 'B' };
  portalTiles[3][3] = { type: 'hill' };
  portalTiles[4][4] = { type: 'hill' };
  portalTiles[3][4] = { type: 'sanctuary' };
  portalTiles[4][3] = { type: 'sanctuary' };

  const portalRift: VariantDefinition = {
    id: 'preset_portal_rift',
    title: 'Grieta de Portales 8×8',
    description: 'Portales dimensionales enlazados (A y B), santuarios protectores y colina central de victoria.',
    category: 'Táctico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000003000,
    width: 8,
    height: 8,
    pieces: cloneCatalog(),
    initialBoard: portalBoard,
    specialTiles: portalTiles,
    startZones: classic.startZones,
    promotionZones: classic.promotionZones,
    rules: { victoryMode: 'king_of_the_hill', allowCastling: true, allowEnPassant: true, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 4. Arena Atómica 8x8
  const atomicPieces = cloneCatalog();
  atomicPieces.queen.abilities = ['atomic_explode'];
  atomicPieces.queen.jsCode = compileBlocksToJs(atomicPieces.queen);
  atomicPieces.rook.abilities = ['atomic_explode'];
  atomicPieces.rook.jsCode = compileBlocksToJs(atomicPieces.rook);
  atomicPieces.knight.abilities = ['atomic_explode'];
  atomicPieces.knight.jsCode = compileBlocksToJs(atomicPieces.knight);
  const atomicTiles = emptyTiles(8, 8);
  atomicTiles[3][3] = { type: 'boost' };
  atomicTiles[4][4] = { type: 'boost' };

  const atomicArena: VariantDefinition = {
    id: 'preset_atomic_arena',
    title: 'Arena Atómica 8×8',
    description: 'Las piezas mayores detonan en un radio 3×3 al capturar; regicidio directo o jaque mate.',
    category: 'Fantasía',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000004000,
    width: 8,
    height: 8,
    pieces: atomicPieces,
    initialBoard: JSON.parse(JSON.stringify(classicBoard)),
    specialTiles: atomicTiles,
    startZones: classic.startZones,
    promotionZones: classic.promotionZones,
    rules: { victoryMode: 'regicide', allowCastling: true, allowEnPassant: true, allowDrops: false, maxTurns: 180, checksToWin: 3 },
  };

  // 5. Fortaleza de Hielo 9x9
  const iceBoard = emptyBoard(9, 9);
  const iceBack = ['rook', 'wizard', 'knight', 'sentinel', 'king', 'sentinel', 'knight', 'wizard', 'rook'];
  placeBackRank(iceBoard, 0, 'b', iceBack);
  placePawnRank(iceBoard, 1, 'b');
  placePawnRank(iceBoard, 7, 'w');
  placeBackRank(iceBoard, 8, 'w', iceBack);
  const iceTiles = emptyTiles(9, 9);
  for (let r = 3; r <= 5; r++) {
    for (let c = 3; c <= 5; c++) {
      iceTiles[r][c] = r === 4 && c === 4 ? { type: 'hill' } : { type: 'ice' };
    }
  }
  iceTiles[4][0] = { type: 'void' };
  iceTiles[4][8] = { type: 'void' };
  iceTiles[2][4] = { type: 'trap' };
  iceTiles[6][4] = { type: 'trap' };

  const iceFortress: VariantDefinition = {
    id: 'preset_ice_fortress_9x9',
    title: 'Fortaleza de Hielo 9×9',
    description: 'Centro helado, Magos Glaciales, Centinelas con escudo, trampas y vacíos laterales.',
    category: 'Fantasía',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000005000,
    width: 9,
    height: 9,
    pieces: cloneCatalog(),
    initialBoard: iceBoard,
    specialTiles: iceTiles,
    startZones: { w: [...rankCoords(7, 9), ...rankCoords(8, 9)], b: [...rankCoords(0, 9), ...rankCoords(1, 9)] },
    promotionZones: { w: rankCoords(0, 9), b: rankCoords(8, 9), promotePool: ['queen', 'wizard', 'sentinel', 'rook'] },
    rules: { victoryMode: 'king_of_the_hill', allowCastling: false, allowEnPassant: true, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 6. Microblitz 5x5
  const microBoard = emptyBoard(5, 5);
  placeBackRank(microBoard, 0, 'b', ['rook', 'knight', 'bishop', 'queen', 'king']);
  placePawnRank(microBoard, 1, 'b');
  placePawnRank(microBoard, 3, 'w');
  placeBackRank(microBoard, 4, 'w', ['rook', 'knight', 'bishop', 'queen', 'king']);

  const micro5x5: VariantDefinition = {
    id: 'preset_micro_5x5',
    title: 'Microblitz 5×5',
    description: 'Variante Gardner ultrarrápida ideal para partidas relámpago y pruebas inmediatas.',
    category: 'Clásico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000006000,
    width: 5,
    height: 5,
    pieces: cloneCatalog(),
    initialBoard: microBoard,
    specialTiles: emptyTiles(5, 5),
    startZones: { w: [...rankCoords(3, 5), ...rankCoords(4, 5)], b: [...rankCoords(0, 5), ...rankCoords(1, 5)] },
    promotionZones: { w: rankCoords(0, 5), b: rankCoords(4, 5), promotePool: ['queen', 'rook', 'bishop', 'knight'] },
    rules: { victoryMode: 'checkmate', allowCastling: false, allowEnPassant: false, allowDrops: true, maxTurns: 120, checksToWin: 3 },
  };

  // 7. Asalto de Cañones 8x9
  const cannonBoard = emptyBoard(9, 8);
  const cBack = ['rook', 'knight', 'cannon', 'queen', 'king', 'cannon', 'knight', 'rook'];
  placeBackRank(cannonBoard, 0, 'b', cBack);
  placePawnRank(cannonBoard, 2, 'b');
  placePawnRank(cannonBoard, 6, 'w');
  placeBackRank(cannonBoard, 8, 'w', cBack);
  const cTiles = emptyTiles(9, 8);
  cTiles[4][2] = { type: 'void' };
  cTiles[4][5] = { type: 'void' };
  cTiles[4][0] = { type: 'heal' };
  cTiles[4][7] = { type: 'heal' };

  const cannonClash: VariantDefinition = {
    id: 'preset_cannon_clash_8x9',
    title: 'Asalto de Cañones 8×9',
    description: 'Duelo táctico con Cañones de salto Xiangqi, puentes centrales y casillas de blindaje.',
    category: 'Táctico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000007000,
    width: 8,
    height: 9,
    pieces: cloneCatalog(),
    initialBoard: cannonBoard,
    specialTiles: cTiles,
    startZones: { w: [...rankCoords(6, 8), ...rankCoords(8, 8)], b: [...rankCoords(0, 8), ...rankCoords(2, 8)] },
    promotionZones: { w: rankCoords(0, 8), b: rankCoords(8, 8), promotePool: ['queen', 'cannon', 'chancellor'] },
    rules: { victoryMode: 'checkmate', allowCastling: false, allowEnPassant: false, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 8. Duelo de Titanes 12x10
  const titanBoard = emptyBoard(10, 12);
  const tBack = [
    'rook', 'cannon', 'knight', 'archbishop', 'dragon', 'queen',
    'king', 'phoenix', 'chancellor', 'assassin', 'sentinel', 'rook',
  ];
  placeBackRank(titanBoard, 0, 'b', tBack);
  placePawnRank(titanBoard, 1, 'b');
  placePawnRank(titanBoard, 8, 'w');
  placeBackRank(titanBoard, 9, 'w', tBack);
  const tTiles = emptyTiles(10, 12);
  tTiles[4][2] = { type: 'portal', pairId: 'A' };
  tTiles[5][9] = { type: 'portal', pairId: 'A' };
  tTiles[4][5] = { type: 'hill' };
  tTiles[5][6] = { type: 'hill' };
  tTiles[3][5] = { type: 'boost' };
  tTiles[6][6] = { type: 'boost' };

  const titans12x10: VariantDefinition = {
    id: 'preset_titans_12x10',
    title: 'Duelo de Titanes 12×10',
    description: 'Gran tablero 12×10 con Dragones atómicos, Fénix, Asesinos, Centinelas y portales.',
    category: 'Fantasía',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000008000,
    width: 12,
    height: 10,
    pieces: cloneCatalog(),
    initialBoard: titanBoard,
    specialTiles: tTiles,
    startZones: { w: [...rankCoords(8, 12), ...rankCoords(9, 12)], b: [...rankCoords(0, 12), ...rankCoords(1, 12)] },
    promotionZones: { w: rankCoords(0, 12), b: rankCoords(9, 12), promotePool: ['dragon', 'phoenix', 'queen', 'assassin'] },
    rules: { victoryMode: 'checkmate', allowCastling: false, allowEnPassant: true, allowDrops: false, maxTurns: 300, checksToWin: 3 },
  };

  // 9. Tres Jaques Clásico 8x8
  const threeCheck: VariantDefinition = {
    ...JSON.parse(JSON.stringify(classic)),
    id: 'preset_three_check',
    title: 'Tres Jaques 8×8',
    description: 'Gana inmediatamente el primer jugador que consiga dar 3 jaques al rey rival.',
    category: 'Clásico',
    createdAt: 1700000009000,
    rules: { victoryMode: 'three_check', allowCastling: true, allowEnPassant: true, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 10. Crazyhouse Dinámico 8x8
  const crazyhouse: VariantDefinition = {
    ...JSON.parse(JSON.stringify(classic)),
    id: 'preset_crazyhouse',
    title: 'Reserva Táctica (Crazyhouse)',
    description: 'Las piezas capturadas pasan a tu reserva para desplegarlas en el tablero en tu turno.',
    category: 'Táctico',
    createdAt: 1700000010000,
    rules: { victoryMode: 'checkmate', allowCastling: true, allowEnPassant: true, allowDrops: true, maxTurns: 200, checksToWin: 3 },
  };

  // --- 5 Nuevos Presets Completos ---

  // 11. Asalto Samurái 8x8
  const samuraiBoard = emptyBoard(8, 8);
  const samBack = ['rook', 'samurai', 'sniper', 'paladin', 'king', 'sniper', 'samurai', 'rook'];
  placeBackRank(samuraiBoard, 0, 'b', samBack);
  placePawnRank(samuraiBoard, 1, 'b');
  placePawnRank(samuraiBoard, 6, 'w');
  placeBackRank(samuraiBoard, 7, 'w', samBack);
  const samTiles = emptyTiles(8, 8);
  samTiles[3][2] = { type: 'sanctuary' };
  samTiles[3][5] = { type: 'sanctuary' };
  samTiles[4][2] = { type: 'sanctuary' };
  samTiles[4][5] = { type: 'sanctuary' };
  samTiles[3][3] = { type: 'boost' };
  samTiles[4][4] = { type: 'boost' };

  const samuraiAssault: VariantDefinition = {
    id: 'preset_samurai_assault_8x8',
    title: 'Asalto Samurái 8×8',
    description: 'Ejércitos de Samuráis, Francotiradores a distancia y Paladines blindados con santuarios e impulsores.',
    category: 'Táctico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000011000,
    width: 8,
    height: 8,
    pieces: cloneCatalog(),
    initialBoard: samuraiBoard,
    specialTiles: samTiles,
    startZones: classic.startZones,
    promotionZones: { w: rankCoords(0, 8), b: rankCoords(7, 8), promotePool: ['samurai', 'paladin', 'sniper', 'queen'] },
    rules: { victoryMode: 'checkmate', allowCastling: false, allowEnPassant: true, allowDrops: false, maxTurns: 200, checksToWin: 3 },
  };

  // 12. Laberinto del Titán 10x10
  const titanLabBoard = emptyBoard(10, 10);
  const titanLabBack = ['rook', 'hydra', 'monolith', 'titan', 'queen', 'king', 'titan', 'monolith', 'hydra', 'rook'];
  placeBackRank(titanLabBoard, 0, 'b', titanLabBack);
  placePawnRank(titanLabBoard, 1, 'b');
  placePawnRank(titanLabBoard, 8, 'w');
  placeBackRank(titanLabBoard, 9, 'w', titanLabBack);
  const titanLabTiles = emptyTiles(10, 10);
  [1, 4, 5, 8].forEach((c) => {
    titanLabTiles[4][c] = { type: 'void' };
    titanLabTiles[5][c] = { type: 'void' };
  });
  titanLabTiles[4][0] = { type: 'heal' };
  titanLabTiles[5][9] = { type: 'heal' };
  titanLabTiles[4][2] = { type: 'portal', pairId: 'A' };
  titanLabTiles[5][7] = { type: 'portal', pairId: 'A' };

  const titanLabyrinth: VariantDefinition = {
    id: 'preset_titan_labyrinth_10x10',
    title: 'Laberinto del Titán 10×10',
    description: 'Titanes saltadores, Hidras y Monolitos cruzando abismos mediante puentes estrechos y portales.',
    category: 'Fantasía',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000012000,
    width: 10,
    height: 10,
    pieces: cloneCatalog(),
    initialBoard: titanLabBoard,
    specialTiles: titanLabTiles,
    startZones: { w: [...rankCoords(8, 10), ...rankCoords(9, 10)], b: [...rankCoords(0, 10), ...rankCoords(1, 10)] },
    promotionZones: { w: rankCoords(0, 10), b: rankCoords(9, 10), promotePool: ['titan', 'hydra', 'queen', 'monolith'] },
    rules: { victoryMode: 'checkmate', allowCastling: false, allowEnPassant: true, allowDrops: false, maxTurns: 250, checksToWin: 3 },
  };

  // 13. Cacería de Francotiradores 8x8
  const sniperBoard = emptyBoard(8, 8);
  const snBack = ['sniper', 'pegasus', 'assassin', 'sniper', 'king', 'assassin', 'pegasus', 'sniper'];
  placeBackRank(sniperBoard, 0, 'b', snBack);
  placePawnRank(sniperBoard, 1, 'b', 'jester');
  placePawnRank(sniperBoard, 6, 'w', 'jester');
  placeBackRank(sniperBoard, 7, 'w', snBack);
  const snTiles = emptyTiles(8, 8);
  snTiles[2][3] = { type: 'trap' };
  snTiles[2][4] = { type: 'trap' };
  snTiles[5][3] = { type: 'trap' };
  snTiles[5][4] = { type: 'trap' };
  snTiles[3][3] = { type: 'heal' };
  snTiles[4][4] = { type: 'heal' };

  const sniperHunt: VariantDefinition = {
    id: 'preset_sniper_hunt_8x8',
    title: 'Cacería de Francotiradores 8×8',
    description: 'Disparos a distancia, Bufones intercambiadores y Asesinos con victoria directa por regicidio.',
    category: 'Táctico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000013000,
    width: 8,
    height: 8,
    pieces: cloneCatalog(),
    initialBoard: sniperBoard,
    specialTiles: snTiles,
    startZones: classic.startZones,
    promotionZones: { w: rankCoords(0, 8), b: rankCoords(7, 8), promotePool: ['sniper', 'assassin', 'pegasus'] },
    rules: { victoryMode: 'regicide', allowCastling: false, allowEnPassant: false, allowDrops: false, maxTurns: 180, checksToWin: 3 },
  };

  // 14. Olimpo 12x12
  const olympusBoard = emptyBoard(12, 12);
  const olyBack = [
    'rook', 'pegasus', 'griffin', 'paladin', 'necromancer', 'queen',
    'king', 'dragon', 'phoenix', 'titan', 'pegasus', 'rook',
  ];
  placeBackRank(olympusBoard, 0, 'b', olyBack);
  placePawnRank(olympusBoard, 1, 'b');
  placePawnRank(olympusBoard, 10, 'w');
  placeBackRank(olympusBoard, 11, 'w', olyBack);
  const olyTiles = emptyTiles(12, 12);
  olyTiles[5][5] = { type: 'hill' };
  olyTiles[5][6] = { type: 'hill' };
  olyTiles[6][5] = { type: 'hill' };
  olyTiles[6][6] = { type: 'hill' };
  olyTiles[3][2] = { type: 'portal', pairId: 'A' };
  olyTiles[8][9] = { type: 'portal', pairId: 'A' };
  olyTiles[3][9] = { type: 'portal', pairId: 'B' };
  olyTiles[8][2] = { type: 'portal', pairId: 'B' };

  const olympus12x12: VariantDefinition = {
    id: 'preset_olympus_12x12',
    title: 'Gran Ajedrez Olímpico 12×12',
    description: 'Escala máxima 12×12 con Grifos, Pegasos, Nigromantes, Titanes, portales cruzados y colina central.',
    category: 'Fantasía',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000014000,
    width: 12,
    height: 12,
    pieces: cloneCatalog(),
    initialBoard: olympusBoard,
    specialTiles: olyTiles,
    startZones: { w: [...rankCoords(10, 12), ...rankCoords(11, 12)], b: [...rankCoords(0, 12), ...rankCoords(1, 12)] },
    promotionZones: { w: rankCoords(0, 12), b: rankCoords(11, 12), promotePool: ['dragon', 'phoenix', 'titan', 'griffin', 'queen'] },
    rules: { victoryMode: 'king_of_the_hill', allowCastling: false, allowEnPassant: true, allowDrops: false, maxTurns: 350, checksToWin: 3 },
  };

  // 15. Arena Blitz 6x6
  const blitzBoard = emptyBoard(6, 6);
  const blitzBack = ['rook', 'samurai', 'jester', 'queen', 'king', 'griffin'];
  placeBackRank(blitzBoard, 0, 'b', blitzBack);
  placePawnRank(blitzBoard, 1, 'b');
  placePawnRank(blitzBoard, 4, 'w');
  placeBackRank(blitzBoard, 5, 'w', blitzBack);
  const blitzTiles = emptyTiles(6, 6);
  blitzTiles[2][2] = { type: 'hill' };
  blitzTiles[3][3] = { type: 'hill' };
  blitzTiles[2][3] = { type: 'ice' };
  blitzTiles[3][2] = { type: 'ice' };

  const blitz6x6: VariantDefinition = {
    id: 'preset_blitz_6x6',
    title: 'Arena Blitz 6×6',
    description: 'Partidas veloces 6×6 con reserva desplegable, hielo central, Samuráis, Bufones y Grifos.',
    category: 'Táctico',
    authorName: 'Kronos Studio',
    authorId: 'system',
    isPublic: true,
    createdAt: 1700000015000,
    width: 6,
    height: 6,
    pieces: cloneCatalog(),
    initialBoard: blitzBoard,
    specialTiles: blitzTiles,
    startZones: { w: [...rankCoords(4, 6), ...rankCoords(5, 6)], b: [...rankCoords(0, 6), ...rankCoords(1, 6)] },
    promotionZones: { w: rankCoords(0, 6), b: rankCoords(5, 6), promotePool: ['queen', 'griffin', 'samurai'] },
    rules: { victoryMode: 'king_of_the_hill', allowCastling: false, allowEnPassant: false, allowDrops: true, maxTurns: 150, checksToWin: 3 },
  };

  // 16. Vampiros y Escudos 8x8
  const vampPieces = cloneCatalog();
  vampPieces.knight.blocks.push({
    id: 'vamp_k_ac',
    kind: 'after_capture',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    afterCaptureEffect: 'gain_shield',
    effectDuration: 1,
    label: 'Al Comer: +1 Escudo',
  });
  vampPieces.bishop.blocks.push({
    id: 'vamp_b_ac',
    kind: 'after_capture',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    afterCaptureEffect: 'heal_allies',
    effectRadius: 2,
    label: 'Al Comer: Curar Aliados (2)',
  });
  vampPieces.knight.jsCode = compileBlocksToJs(vampPieces.knight);
  vampPieces.bishop.jsCode = compileBlocksToJs(vampPieces.bishop);

  const vampireShields: VariantDefinition = {
    ...JSON.parse(JSON.stringify(classic)),
    id: 'preset_vampire_shields',
    title: 'Vampiros y Escudos 8×8',
    description: 'Caballos ganan escudos al comer y Alfiles bendicen aliados cercanos en radio 2.',
    category: 'Fantasía',
    createdAt: 1700000016000,
    pieces: vampPieces,
  };

  // 17. Frenesí de Batalla 8x8
  const frenzyPieces = cloneCatalog();
  frenzyPieces.queen.blocks.push({
    id: 'frz_q_ac',
    kind: 'after_capture',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    afterCaptureEffect: 'extra_turn',
    label: 'Al Comer: Turno Extra',
  });
  frenzyPieces.rook.blocks.push({
    id: 'frz_r_sp',
    kind: 'trample',
    directions: 'orthogonal',
    maxRange: 4,
    condition: 'always',
    label: 'Embestida (4)',
  });
  frenzyPieces.queen.jsCode = compileBlocksToJs(frenzyPieces.queen);
  frenzyPieces.rook.jsCode = compileBlocksToJs(frenzyPieces.rook);

  const frenzyBattle: VariantDefinition = {
    ...JSON.parse(JSON.stringify(classic)),
    id: 'preset_frenzy_battle',
    title: 'Frenesí y Embestida 8×8',
    description: 'Las Damas obtienen un turno extra al capturar por primera vez y las Torres embisten rivales.',
    category: 'Táctico',
    createdAt: 1700000017000,
    pieces: frenzyPieces,
  };

  // 18. Fénix y Sombras 8x8
  const shadowPieces = cloneCatalog();
  shadowPieces.phoenix.blocks.push({
    id: 'phx_rebirth',
    kind: 'special_ability',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    specialAbilityEffect: 'phoenix_rebirth',
    label: 'Renacimiento del Fénix',
  });
  shadowPieces.assassin.blocks.push({
    id: 'assn_cloak',
    kind: 'special_ability',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    specialAbilityEffect: 'shadow_cloak',
    label: 'Manto de Sombra',
  });
  shadowPieces.phoenix.jsCode = compileBlocksToJs(shadowPieces.phoenix);
  shadowPieces.assassin.jsCode = compileBlocksToJs(shadowPieces.assassin);
  const shadowBoard = emptyBoard(8, 8);
  const shBack = ['rook', 'assassin', 'knight', 'phoenix', 'king', 'sniper', 'assassin', 'rook'];
  placeBackRank(shadowBoard, 0, 'b', shBack);
  placePawnRank(shadowBoard, 1, 'b');
  placePawnRank(shadowBoard, 6, 'w');
  placeBackRank(shadowBoard, 7, 'w', shBack);

  const phoenixShadows: VariantDefinition = {
    ...JSON.parse(JSON.stringify(classic)),
    id: 'preset_phoenix_shadows',
    title: 'Fénix y Sombras 8×8',
    description: 'Fénix inmortales que renacen en su base y Asesinos con Manto de Sombra anti-artillería.',
    category: 'Fantasía',
    createdAt: 1700000018000,
    pieces: shadowPieces,
    initialBoard: shadowBoard,
  };

  // 19. Vanguardia Sísmica 9x9
  const seismicPieces = cloneCatalog();
  seismicPieces.titan.blocks.push({
    id: 'tit_push',
    kind: 'after_capture',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    afterCaptureEffect: 'seismic_push',
    effectRadius: 2,
    label: 'Al Comer: Onda Sísmica',
  });
  seismicPieces.sentinel.blocks.push({
    id: 'snt_thorns',
    kind: 'special_ability',
    directions: 'omnidirectional',
    maxRange: 1,
    condition: 'always',
    specialAbilityEffect: 'thorns_retaliate',
    effectDuration: 2,
    label: 'Espinas Glaciales',
  });
  seismicPieces.titan.jsCode = compileBlocksToJs(seismicPieces.titan);
  seismicPieces.sentinel.jsCode = compileBlocksToJs(seismicPieces.sentinel);

  const seismicVanguard: VariantDefinition = {
    ...JSON.parse(JSON.stringify(iceFortress)),
    id: 'preset_seismic_vanguard_9x9',
    title: 'Vanguardia Sísmica 9×9',
    description: 'Titanes con onda expansiva tras capturar y Centinelas con espinas que congelan a sus atacantes.',
    category: 'Táctico',
    createdAt: 1700000019000,
    pieces: seismicPieces,
  };

  return [
    classic,
    capablanca,
    portalRift,
    atomicArena,
    iceFortress,
    micro5x5,
    cannonClash,
    titans12x10,
    threeCheck,
    crazyhouse,
    samuraiAssault,
    titanLabyrinth,
    sniperHunt,
    olympus12x12,
    blitz6x6,
    vampireShields,
    frenzyBattle,
    phoenixShadows,
    seismicVanguard,
  ];
}

// --- 10 Configuraciones Rápidas de Tablero y Reglas para el Editor ---
export interface BoardConfigPreset {
  id: string;
  name: string;
  description: string;
  apply: (current: VariantDefinition) => VariantDefinition;
}

export const BOARD_CONFIG_PRESETS: BoardConfigPreset[] = [
  {
    id: 'cfg_duel_4x4',
    name: '1. Duelo Relámpago 4×4 (Regicidio)',
    description: 'Compacta el tablero a 4×4, coloca Reyes y piezas rápidas con victoria por regicidio directo.',
    apply: (v) => {
      const b = emptyBoard(4, 4);
      placeBackRank(b, 0, 'b', ['rook', 'queen', 'king', 'knight']);
      placePawnRank(b, 1, 'b');
      placePawnRank(b, 2, 'w');
      placeBackRank(b, 3, 'w', ['rook', 'queen', 'king', 'knight']);
      return {
        ...v,
        width: 4,
        height: 4,
        initialBoard: b,
        specialTiles: emptyTiles(4, 4),
        startZones: { w: [...rankCoords(2, 4), ...rankCoords(3, 4)], b: [...rankCoords(0, 4), ...rankCoords(1, 4)] },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 4), b: rankCoords(3, 4) },
        rules: { ...v.rules, victoryMode: 'regicide', allowCastling: false, allowEnPassant: false },
      };
    },
  },
  {
    id: 'cfg_blitz_6x6',
    name: '2. Escaramuza 6×6 + Reserva',
    description: 'Prepara un tablero 6×6 estilo Los Álamos con reserva desplegable Crazyhouse activa.',
    apply: (v) => {
      const b = emptyBoard(6, 6);
      placeBackRank(b, 0, 'b', ['rook', 'knight', 'queen', 'king', 'bishop', 'rook']);
      placePawnRank(b, 1, 'b');
      placePawnRank(b, 4, 'w');
      placeBackRank(b, 5, 'w', ['rook', 'knight', 'queen', 'king', 'bishop', 'rook']);
      return {
        ...v,
        width: 6,
        height: 6,
        initialBoard: b,
        specialTiles: emptyTiles(6, 6),
        startZones: { w: [...rankCoords(4, 6), ...rankCoords(5, 6)], b: [...rankCoords(0, 6), ...rankCoords(1, 6)] },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 6), b: rankCoords(5, 6) },
        rules: { ...v.rules, victoryMode: 'checkmate', allowCastling: false, allowDrops: true },
      };
    },
  },
  {
    id: 'cfg_koth_central',
    name: '3. Colina del Rey Simétrica',
    description: 'Activa el modo Colina del Rey y marca el centro del tablero con Colinas y Santuarios.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      const mc = Math.floor(v.width / 2);
      if (t[mr]?.[mc] !== undefined) t[mr][mc] = { type: 'hill' };
      if (t[mr - 1]?.[mc - 1] !== undefined) t[mr - 1][mc - 1] = { type: 'hill' };
      if (t[mr]?.[mc - 1] !== undefined) t[mr][mc - 1] = { type: 'sanctuary' };
      if (t[mr - 1]?.[mc] !== undefined) t[mr - 1][mc] = { type: 'sanctuary' };
      return { ...v, specialTiles: t, rules: { ...v.rules, victoryMode: 'king_of_the_hill' } };
    },
  },
  {
    id: 'cfg_ice_corridor',
    name: '4. Corredor Glacial Central',
    description: 'Pinta una franja central de hielo deslizante con trampas tácticas en los flancos.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      for (let c = 1; c < v.width - 1; c++) {
        t[mr][c] = { type: 'ice' };
        if (mr - 1 >= 0) t[mr - 1][c] = { type: 'ice' };
      }
      t[mr][0] = { type: 'trap' };
      t[mr][v.width - 1] = { type: 'trap' };
      return { ...v, specialTiles: t };
    },
  },
  {
    id: 'cfg_portal_nexus',
    name: '5. Red de 3 Portales (A, B, C)',
    description: 'Distribuye tres pares de portales dimensionales enlazados simétricamente.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const rLow = Math.min(v.height - 2, Math.max(2, Math.floor(v.height * 0.65)));
      const rHigh = Math.max(1, v.height - 1 - rLow);
      if (v.width >= 4) {
        t[rHigh][0] = { type: 'portal', pairId: 'A' };
        t[rLow][v.width - 1] = { type: 'portal', pairId: 'A' };
        t[rHigh][v.width - 1] = { type: 'portal', pairId: 'B' };
        t[rLow][0] = { type: 'portal', pairId: 'B' };
        const mc = Math.floor(v.width / 2);
        t[rHigh][mc] = { type: 'portal', pairId: 'C' };
        t[rLow][Math.max(0, mc - 1)] = { type: 'portal', pairId: 'C' };
      }
      return { ...v, specialTiles: t };
    },
  },
  {
    id: 'cfg_forges_regicide',
    name: '6. Forjas de Escudo + Regicidio',
    description: 'Coloca 4 Forjas de Escudo en los cuadrantes medios y activa victoria por regicidio.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const r1 = Math.max(1, Math.floor(v.height * 0.35));
      const r2 = Math.min(v.height - 2, Math.floor(v.height * 0.65));
      const c1 = Math.max(1, Math.floor(v.width * 0.25));
      const c2 = Math.min(v.width - 2, v.width - 1 - c1);
      t[r1][c1] = { type: 'heal' };
      t[r1][c2] = { type: 'heal' };
      t[r2][c1] = { type: 'heal' };
      t[r2][c2] = { type: 'heal' };
      return { ...v, specialTiles: t, rules: { ...v.rules, victoryMode: 'regicide' } };
    },
  },
  {
    id: 'cfg_three_check_boost',
    name: '7. Tormenta de Tres Jaques',
    description: 'Cambia la regla de victoria a 3 Jaques e instala impulsores de ataque en el centro.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      const mc = Math.floor(v.width / 2);
      t[mr][mc] = { type: 'boost' };
      if (mc - 1 >= 0) t[mr - 1 >= 0 ? mr - 1 : mr][mc - 1] = { type: 'boost' };
      return { ...v, specialTiles: t, rules: { ...v.rules, victoryMode: 'three_check', checksToWin: 3 } };
    },
  },
  {
    id: 'cfg_abyss_bridges',
    name: '8. Puentes sobre el Abismo',
    description: 'Crea una barrera central de abismos dejando pasos estrechos fortificados.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      for (let c = 0; c < v.width; c++) {
        if (c === 1 || c === Math.floor(v.width / 2) || c === v.width - 2) {
          t[mr][c] = { type: 'sanctuary' };
        } else {
          t[mr][c] = { type: 'void' };
        }
      }
      return { ...v, specialTiles: t };
    },
  },
  {
    id: 'cfg_grand_10x10',
    name: '9. Gran Tablero 10×10 Híbrido',
    description: 'Ajusta el tablero a 10×10 con Arzobispos, Cancilleres, Samuráis y Francotiradores.',
    apply: (v) => {
      const b = emptyBoard(10, 10);
      const back = ['rook', 'knight', 'archbishop', 'samurai', 'queen', 'king', 'sniper', 'chancellor', 'knight', 'rook'];
      placeBackRank(b, 0, 'b', back);
      placePawnRank(b, 1, 'b');
      placePawnRank(b, 8, 'w');
      placeBackRank(b, 9, 'w', back);
      return {
        ...v,
        width: 10,
        height: 10,
        initialBoard: b,
        specialTiles: emptyTiles(10, 10),
        startZones: { w: [...rankCoords(8, 10), ...rankCoords(9, 10)], b: [...rankCoords(0, 10), ...rankCoords(1, 10)] },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 10), b: rankCoords(9, 10) },
      };
    },
  },
  {
    id: 'cfg_imperial_12x12',
    name: '10. Campo Imperial 12×12 Total',
    description: 'Despliega un campo 12×12 completo con Titanes, Grifos, Pegasos, Dragones y Fénix.',
    apply: (v) => {
      const b = emptyBoard(12, 12);
      const back = ['rook', 'pegasus', 'griffin', 'paladin', 'titan', 'queen', 'king', 'dragon', 'phoenix', 'necromancer', 'pegasus', 'rook'];
      placeBackRank(b, 0, 'b', back);
      placePawnRank(b, 1, 'b');
      placePawnRank(b, 10, 'w');
      placeBackRank(b, 11, 'w', back);
      return {
        ...v,
        width: 12,
        height: 12,
        initialBoard: b,
        specialTiles: emptyTiles(12, 12),
        startZones: { w: [...rankCoords(10, 12), ...rankCoords(11, 12)], b: [...rankCoords(0, 12), ...rankCoords(1, 12)] },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 12), b: rankCoords(11, 12) },
      };
    },
  },
  {
    id: 'cfg_siege_7x7_nopawns',
    name: '11. Asedio 7×7 (Sin Peones)',
    description: 'Tablero compacto 7×7 con piezas puras de ataque, trampas centrales y victoria por regicidio.',
    apply: (v) => {
      const b = emptyBoard(7, 7);
      const back = ['rook', 'knight', 'samurai', 'king', 'queen', 'assassin', 'rook'];
      placeBackRank(b, 0, 'b', back);
      placeBackRank(b, 6, 'w', back);
      const t = emptyTiles(7, 7);
      t[3][1] = { type: 'trap' };
      t[3][5] = { type: 'trap' };
      t[3][3] = { type: 'hill' };
      return {
        ...v,
        width: 7,
        height: 7,
        initialBoard: b,
        specialTiles: t,
        startZones: { w: rankCoords(6, 7), b: rankCoords(0, 7) },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 7), b: rankCoords(6, 7) },
        rules: { ...v.rules, victoryMode: 'regicide', allowCastling: false },
      };
    },
  },
  {
    id: 'cfg_sanctuary_island',
    name: '12. Isla de Santuarios y Forjas',
    description: 'Genera 4 Santuarios protectores y 2 Forjas de Escudo rodeando el eje central.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      const mc = Math.floor(v.width / 2);
      const pts: [number, number][] = [
        [mr - 1, mc - 1],
        [mr - 1, mc],
        [mr, mc - 1],
        [mr, mc],
      ];
      pts.forEach(([r, c], idx) => {
        if (t[r]?.[c] !== undefined) {
          t[r][c] = { type: idx % 2 === 0 ? 'sanctuary' : 'heal' };
        }
      });
      return { ...v, specialTiles: t };
    },
  },
  {
    id: 'cfg_elimination_chaos',
    name: '13. Arena de Eliminación Total',
    description: 'Cambia la condición de victoria a Eliminación Total sin enroques y límite de 150 turnos.',
    apply: (v) => ({
      ...v,
      rules: { ...v.rules, victoryMode: 'elimination', allowCastling: false, maxTurns: 150 },
    }),
  },
  {
    id: 'cfg_chess960_sym',
    name: '14. Formación Chess960 Aleatoria',
    description: 'Baraja aleatoriamente la primera fila manteniendo reyes y piezas simétricas entre bandos.',
    apply: (v) => {
      const b = v.initialBoard.map((row) => [...row]);
      const piecesRow = b[v.height - 1].map((c) => c?.defId || null);
      const nonEmptyIndices = piecesRow.map((d, i) => (d ? i : -1)).filter((i) => i >= 0);
      const defs = nonEmptyIndices.map((i) => piecesRow[i]!);
      for (let i = defs.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [defs[i], defs[j]] = [defs[j], defs[i]];
      }
      nonEmptyIndices.forEach((col, k) => {
        b[v.height - 1][col] = { defId: defs[k], color: 'w' };
        b[0][col] = { defId: defs[k], color: 'b' };
      });
      return { ...v, initialBoard: b };
    },
  },
  {
    id: 'cfg_fortress_11x11',
    name: '15. Fortaleza Real 11×11',
    description: 'Tablero impar 11×11 con eje central único en Colina del Rey y vacíos en las esquinas.',
    apply: (v) => {
      const b = emptyBoard(11, 11);
      const back = ['rook', 'knight', 'bishop', 'archbishop', 'queen', 'king', 'chancellor', 'bishop', 'knight', 'cannon', 'rook'];
      placeBackRank(b, 0, 'b', back);
      placePawnRank(b, 1, 'b');
      placePawnRank(b, 9, 'w');
      placeBackRank(b, 10, 'w', back);
      const t = emptyTiles(11, 11);
      t[5][5] = { type: 'hill' };
      t[5][0] = { type: 'void' };
      t[5][10] = { type: 'void' };
      return {
        ...v,
        width: 11,
        height: 11,
        initialBoard: b,
        specialTiles: t,
        startZones: { w: [...rankCoords(9, 11), ...rankCoords(10, 11)], b: [...rankCoords(0, 11), ...rankCoords(1, 11)] },
        promotionZones: { ...v.promotionZones, w: rankCoords(0, 11), b: rankCoords(10, 11) },
        rules: { ...v.rules, victoryMode: 'king_of_the_hill', allowCastling: false },
      };
    },
  },
  {
    id: 'cfg_boost_crossroads',
    name: '16. Cruce de Impulsores y Hielo',
    description: 'Añade impulsores en X y pasillos helados para acelerar ataques combinados en cualquier tamaño.',
    apply: (v) => {
      const t = v.specialTiles.map((row) => row.map((c) => (c ? { ...c } : null)));
      const mr = Math.floor(v.height / 2);
      const mc = Math.floor(v.width / 2);
      if (t[mr]?.[mc] !== undefined) t[mr][mc] = { type: 'boost' };
      [
        [mr - 1, mc - 1],
        [mr - 1, mc + 1],
        [mr + 1, mc - 1],
        [mr + 1, mc + 1],
      ].forEach(([r, c]) => {
        if (t[r]?.[c] !== undefined) t[r][c] = { type: 'ice' };
      });
      return { ...v, specialTiles: t };
    },
  },
];

