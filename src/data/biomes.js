// Biomes: map colour and glyph, plus what a settlement there finds on the ground.
export const BIOMES = {
  forest: { n: 'Oakwood', c: '#3f7a3a', g: '♣', tree: .13, shrub: .05, wood: ['oak', 'birch', 'ash'], soil: 3, sm: 'loam', grass: '#4c7d3a', fauna: ['deer', 'deer', 'rabbit', 'boar', 'fox', 'crow'] },
  birch: { n: 'Birch downs', c: '#7fa650', g: '♠', tree: .07, shrub: .06, wood: ['birch', 'birch', 'ash'], soil: 3, sm: 'loam', grass: '#6d9446', fauna: ['rabbit', 'rabbit', 'pheasant', 'deer', 'fox'] },
  pine: { n: 'Pine highland', c: '#2c5f4c', g: '↑', tree: .12, shrub: .03, wood: ['pine', 'pine', 'birch'], soil: 2, sm: 'loam', grass: '#46704a', hilly: 1, fauna: ['deer', 'boar', 'wolfling', 'crow', 'rabbit'] },
  marsh: { n: 'Willow marsh', c: '#587050', g: '"', tree: .07, shrub: .1, wood: ['willow'], soil: 4, sm: 'peat', grass: '#5c7440', wet: 1, fauna: ['heron', 'frog', 'frog', 'boar', 'adder'] },
  mangrove: { n: 'Rootwater', c: '#3f6e5c', g: '§', tree: .1, shrub: .1, wood: ['willow', 'ferntree'], soil: 4, sm: 'peat', grass: '#4c7450', wet: 1, fauna: ['heron', 'frog', 'adder', 'monitor'] },
  moor: { n: 'Heather moor', c: '#83647c', g: '~', tree: .015, shrub: .09, wood: ['birch'], soil: 2, sm: 'peat', grass: '#7a6a5c', fauna: ['pheasant', 'rabbit', 'fox', 'adder', 'crow'] },
  dunes: { n: 'Clay barrens', c: '#b08850', g: '.', tree: .01, shrub: .02, wood: ['pine'], soil: 4, sm: 'red clay', grass: '#a08850', fauna: ['adder', 'rabbit', 'fox'] },
  desert: { n: 'Sand sea', c: '#d8bc74', g: '∙', tree: .004, shrub: .014, wood: ['ferntree'], soil: 4, sm: 'sand', grass: '#cdb270', fauna: ['adder', 'monitor'] },
  grass: { n: 'Windy grassland', c: '#8fae58', g: ',', tree: .02, shrub: .07, wood: ['birch', 'ash'], soil: 4, sm: 'loam', grass: '#7fa04c', fauna: ['rabbit', 'rabbit', 'pheasant', 'deer', 'fox'] },
  savanna: { n: 'Gold savanna', c: '#b8a848', g: ';', tree: .025, shrub: .05, wood: ['ash', 'ferntree'], soil: 3, sm: 'loam', grass: '#ab9c48', fauna: ['deer', 'deer', 'monitor', 'boar', 'crow'] },
  fernwood: { n: 'Fernwood', c: '#1f6e3c', g: '♠', tree: .19, shrub: .1, wood: ['ferntree', 'ferntree', 'willow'], soil: 4, sm: 'red clay', grass: '#3a7a3c', fauna: ['monitor', 'frog', 'boar', 'adder', 'crow'] },
  tundra: { n: 'Frost tundra', c: '#b4c4c0', g: '_', tree: .008, shrub: .02, wood: ['pine'], soil: 2, sm: 'peat', grass: '#a8b8b0', fauna: ['rabbit', 'wolfling', 'fox'] },
  glacier: { n: 'Glacier', c: '#e4eef4', g: '░', no: 1, tree: .003, shrub: .004, wood: ['pine'], soil: 3, sm: 'loam', grass: '#dfe9ee', fauna: ['rabbit', 'wolfling'] },
  mountain: { n: 'Mountain', c: '#8a8a94', g: '▲', no: 1, tree: .02, shrub: .02, wood: ['pine'], soil: 0, sm: 'loam', grass: '#7c8470', hilly: 1, bare: 1, fauna: ['crow', 'wolfling'] },
  lake: { n: 'Lake', c: '#3a6c98', g: '≈', no: 1, flood: 1, tree: .02, shrub: .06, wood: ['willow'], soil: 4, sm: 'sand', grass: '#5c7440', fauna: ['heron', 'frog'] },
  sea: { n: 'Cold sea', c: '#28486c', g: '≈', no: 1, flood: 1, tree: 0, shrub: .02, wood: ['ferntree'], soil: 4, sm: 'sand', grass: '#cdb270', fauna: ['heron', 'crow'] },
};
