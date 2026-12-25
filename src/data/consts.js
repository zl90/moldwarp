// Site dimensions, clocks, tile types and flags.
export const W = 96, H = 96, D = 32, L = W * H, N = L * D;
export const BASE = 23;            // ordinary ground level
export const TPD = 600;            // ticks per day
export const DPS = 7;              // days per season
export const DPY = DPS * 4;
export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const T = { AIR: 0, WALL: 1, FLOOR: 2, RAMP: 3, STAIR: 4, TREE: 5, SHRUB: 6, EMBER: 7, FORT: 8, FUNGUS: 9 };
export const F = { SOURCE: 1, MUD: 2, SMOOTH: 4, ENGRAVED: 8, GRASS: 16, OUTSIDE: 32, BLOOD: 64, BUILT: 128, AQUIFER: 256, ICE: 512, TRACK: 1024, WEB: 2048, CAP: 4096, SLIT: 8192, ROOF: 16384 };
