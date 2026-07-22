/** Canonical Wave genre catalog — groupSlug + genres for seed/Browse. */

export type GenreSeed = {
  slug: string;
  name: string;
  groupSlug: string;
  groupName: string;
  groupSort: number;
  sortOrder: number;
  source: string;
};

function genres(
  groupSlug: string,
  groupName: string,
  groupSort: number,
  names: string[],
  source = 'seed',
): GenreSeed[] {
  return names.map((name, index) => ({
    slug: slugifyGenre(name),
    name,
    groupSlug,
    groupName,
    groupSort,
    sortOrder: index + 1,
    source,
  }));
}

export function slugifyGenre(name: string) {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const GENRE_CATALOG: GenreSeed[] = [
  ...genres('hip-hop-rnb', 'Hip Hop / R&B', 1, [
    'Hip Hop',
    'Trap',
    'R&B',
    'Pluggnb',
    'Rage',
    'Drill',
    'UK Drill',
    'Lo-Fi Hip Hop',
    'Boom Bap',
    'Brazilian Funk',
    'Soul',
    'Neo Soul',
    'Future Soul',
    'Reggaeton',
    'Dancehall',
    'Jersey Club',
    'Moombahton',
    'Future Bass',
    'Glitch Hop',
  ]),
  ...genres('house-techno', 'House / Techno', 2, [
    'Techno',
    'House',
    'Tech House',
    'Deep House',
    'Nu Disco',
    'Afro House',
    'Amapiano',
    'Disco',
    'Electro',
    'Minimal Techno',
    'Dub Techno',
    'Hard Techno',
    'UK Garage',
    'Speed Garage',
    'Rave',
    'Melodic Techno',
    'French House',
    'Acid House',
    'Bass House',
    'Progressive House',
    'Melodic House',
    'Big Room House',
    'Hardstyle',
  ]),
  ...genres('pop-edm', 'Pop / EDM', 3, [
    'Pop',
    'EDM',
    'Indie Pop',
    'Afropop & Afrobeats',
    'Hyperpop',
    'Synth-Pop',
    'K-Pop',
    'Bedroom Pop',
    'Dream Pop',
    'Drift Phonk',
    'Trap EDM',
    'Trance',
    'Psytrance',
    'Eurodance',
    'Future House',
    'Fidget House',
    'Tropical House',
  ]),
  ...genres('live-sounds', 'Live Sounds', 4, [
    'Rock',
    'Indie Rock',
    'Indie Dance',
    'Jazz',
    'Blues',
    'Gospel',
    'Heavy Metal',
    'Funk',
    'Dub',
    'Reggae',
    'Afrobeat',
    'Folk',
    'Country',
    'Classical',
    'Shoegaze',
    'Emo',
    'Punk',
    'Post-Punk',
    'Bossa Nova',
    'Cumbia',
    'Salsa',
    'Flamenco',
    'Samba',
  ]),
  ...genres('bass-music', 'Bass Music', 5, [
    'Drum and Bass',
    'Jungle',
    'Jump Up DnB',
    'Drumstep',
    'Breakbeat',
    'Dubstep',
    'Tearout Dubstep',
    'Grime',
    'Leftfield Bass',
  ]),
  ...genres('electronic', 'Electronic', 6, [
    'Downtempo',
    'Ambient',
    'Synthwave',
    'Chillout',
    'Indie Electronic',
    'Chillwave',
    'IDM',
    'Experimental',
    'Industrial',
    'Chiptune',
    'Trip Hop',
    'Footwork',
  ]),
  // Legacy Wave demo tags (kept so existing seed tracks stay linked)
  ...genres(
    'electronic',
    'Electronic',
    6,
    ['Synth Fiction', 'Vocal Forge', 'Neon Soul'],
    'seed-legacy',
  ).map((genre, index) => ({
    ...genre,
    sortOrder: 100 + index,
  })),
];
