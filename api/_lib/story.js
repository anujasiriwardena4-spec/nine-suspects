'use strict';
/* Nine Suspects: story content (settings, names) and the text of every kind of statement. Server only. */

const FIRST = ['Imogen', 'Rafferty', 'Odette', 'Barnaby', 'Cressida', 'Tobias', 'Marguerite', 'Ignatius', 'Philippa', 'Leopold', 'Wilhelmina', 'Augustin', 'Delphine', 'Ambrose', 'Henrietta', 'Casimir', 'Beatrix', 'Lucian', 'Rosalind', 'Percival', 'Octavia', 'Fitzgerald', 'Ottoline', 'Hamish', 'Seraphina', 'Montgomery', 'Clementine', 'Horatio', 'Genevieve', 'Valentin', 'Winifred', 'Lysander', 'Amara', 'Tomas', 'Priya', 'Kenji', 'Zainab', 'Mateo', 'Ingrid', 'Anselm'];
const LAST = ['Vale', 'Pryce', 'Thorne', 'Marsh', 'Quill', 'Hale', 'Fenwick', 'Dunmore', 'Ashby', 'Calloway', 'Wren', 'Sable', 'Harrow', 'Lockhart', 'Mercer', 'Okafor', 'Petrov', 'Ramsay', 'Sinclair', 'Tolliver', 'Underhill', 'Voss', 'Whitlock', 'Yarrow', 'Zeller', 'Bellamy', 'Crane', 'Doyle', 'Ellery', 'Finch', 'Gable', 'Hollis', 'Iverson', 'Jarvis', 'Kestrel', 'Lorimer', 'Merrow', 'Navarro', 'Oakes', 'Penhallow', 'Rook', 'Strand', 'Tarn', 'Upton', 'Verity', 'Nakamura', 'Haddad', 'Mbeki', 'Lindqvist', 'Castellano', 'Iyer', 'Kowalski'];

const NOTES = [
  'Says they were fetching a glass of water.', 'Has worked here for eleven years.', 'Was overheard arguing with {victim} last week.',
  'Claims to have been in the cloakroom.', 'Owes {victim} a small favour.', 'Arrived late and left early.', 'Was humming loudly all evening.',
  'Swears they saw nothing at all.', 'Collects antique keys.', 'Has a spotless record.', 'Received an unsigned letter last month.',
  'Hates crowds.', 'Is an old friend of {victim}.', 'Kept checking their watch.', 'Brought a flask of cold tea.', 'Is allergic to dust.',
  'Speaks four languages.', 'Was last in line for supper.', 'Says they were asleep on a bench.', 'Was seen polishing their shoes.',
  'Has a cousin in the police.', 'Wrote a poem about the evening.', 'Never sits down.', 'Refuses to say where they were.',
];

// Everything here is flavour. The statements decide the case.
const SETTINGS = [
  {
    id: 'violin', title: 'The Vanishing Violin', word: 'thief', victim: { name: 'Maestro Aldous Penn', role: 'conductor' },
    intro: 'On opening night at Marlowe Concert Hall, Maestro Aldous Penn left his 1714 Stradivarius backstage during the interval. When he came back, the case was open and empty.',
    photo: 'A backstage photograph taken at 8:55 pm shows everyone with access to the green room.',
    roles: ['first violin', 'cellist', 'stagehand', 'usher', 'music critic', 'patron', "conductor's assistant", 'box-office clerk', 'piano tuner'],
    wroles: ['cloakroom attendant', 'programme seller', 'lighting technician', 'bar manager', 'security guard', 'harpist', 'page turner', 'window cleaner'],
  },
  {
    id: 'jade', title: 'The Jade Dragon Affair', word: 'thief', victim: { name: 'Curator Mabel Okonkwo', role: 'curator' },
    intro: "During the Ashgrove Museum's donor dinner, the jade dragon vanished from its case in the Orient Wing. The alarm never sounded, and Curator Mabel Okonkwo wants answers by midnight.",
    photo: "The event photographer's last frame, taken at 9:10 pm, shows the nine guests who had wandered into the east gallery.",
    roles: ['night curator', 'security guard', 'caterer', 'major donor', 'restorer', 'auctioneer', 'museum intern', 'society journalist', 'tour guide'],
    wroles: ['coat-check clerk', 'sommelier', 'harpist', 'florist', 'valet', 'electrician', "photographer's assistant", 'cleaner'],
  },
  {
    id: 'train', title: 'The Midnight Express', word: 'thief', victim: { name: 'Countess Odalys Brandt', role: 'passenger' },
    intro: "Somewhere past Dijon, Countess Odalys Brandt's ruby necklace disappeared from her locked compartment. The Calais Night Express does not stop again until dawn.",
    photo: 'A snapshot taken in the dining car at 11:40 pm catches the nine passengers who were still awake.',
    roles: ['conductor', 'head chef', 'stage magician', 'banker', 'travelling doctor', 'journalist', "diplomat's secretary", 'antique dealer', 'night porter'],
    wroles: ['dining-car waiter', 'sleeper attendant', 'telegraph clerk', 'boot boy', 'violinist', 'nanny', 'retired colonel', 'stoker'],
  },
  {
    id: 'hotel', title: 'The Blackout at Gull\u2019s Rest', word: 'thief', victim: { name: 'Mr. Bartholomew Crisp', role: 'hotel owner' },
    intro: "A storm cut the power at the Gull's Rest Hotel for six minutes. When the lights came back, Mr. Crisp found his office safe standing open and empty.",
    photo: 'A flash photograph taken in the lobby at 10:20 pm, during the blackout, lit up nine faces.',
    roles: ['night porter', 'chambermaid', 'retired colonel', 'head chef', 'pianist', 'fisherman', 'tax inspector', 'widow in room four', 'hotel apprentice'],
    wroles: ['barmaid', 'lighthouse keeper', 'taxi driver', 'postmistress', 'gardener', 'honeymooner', 'handyman', 'guest in room nine'],
  },
  {
    id: 'library', title: 'The Missing First Folio', word: 'thief', victim: { name: 'Dr. Ignatius Bell', role: 'keeper of rare books' },
    intro: "During a power cut at Brackwell University Library, the First Folio was lifted from the locked case in the Reading Room. Dr. Ignatius Bell has sealed the doors.",
    photo: 'A security camera still taken at 7:30 pm shows the nine people in the Reading Room when the lights failed.',
    roles: ['chief librarian', 'English professor', 'graduate student', 'night cleaner', 'book donor', 'archivist', 'security guard', 'visiting scholar', 'bookbinder'],
    wroles: ['porter', 'cafe manager', "dean's secretary", 'locksmith', 'undergraduate', 'electrician', 'archive intern', 'retired professor'],
  },
  {
    id: 'fete', title: 'The Great Cake Sabotage', word: 'saboteur', victim: { name: 'Mrs. Winifred Plum', role: 'reigning champion' },
    intro: "Ten minutes before judging at the Pembridge Village F\u00eate, Mrs. Winifred Plum's prize lemon cake was swapped for a slab of salted sponge. Someone wants her title.",
    photo: "The f\u00eate committee's photograph, taken at 2:50 pm beside the baking tent, shows everyone who was near the cake table.",
    roles: ['rival baker', 'head judge', 'vicar', 'village mayor', 'dairy farmer', 'schoolteacher', 'jam stallholder', 'f\u00eate organiser', 'retired grocer'],
    wroles: ['tombola seller', 'bell ringer', 'scout leader', 'ice-cream vendor', 'lollipop lady', 'pony-ride man', 'church organist', 'raffle steward'],
  },
  {
    id: 'studio', title: 'The Final Reel', word: 'thief', victim: { name: 'Director Vivian Strand', role: 'director' },
    intro: "The night before the premiere, the only print of the final reel of Dust and Lanterns vanished from the Hollow Oak Studios vault. Director Vivian Strand has until morning to find it.",
    photo: 'The wrap-party photograph, taken at 6:15 pm on Stage 3, shows the nine people who held vault passes.',
    roles: ['lead actor', 'stunt double', 'film editor', 'costume designer', 'studio producer', 'caterer', 'security guard', 'film critic', 'sound engineer'],
    wroles: ['clapper loader', 'make-up artist', 'runner', 'carpenter', 'extra in the crowd scene', 'receptionist', 'prop master', 'boom operator'],
  },
  {
    id: 'airship', title: 'The Aurora Incident', word: 'thief', victim: { name: 'Captain Hester Rowe', role: 'captain' },
    intro: "Over the mid-Atlantic, the brass chronometer of the airship Aurora was lifted from the bridge. Without it the navigator cannot fix the ship's position, and Captain Hester Rowe is not amused.",
    photo: 'A lantern-lit photograph taken in the promenade lounge at 3:05 am shows the nine crew and passengers still awake.',
    roles: ['navigator', 'steward', 'radio operator', 'duchess', 'chief engineer', "ship's cook", 'inventor', 'stowaway', 'cabin attendant'],
    wroles: ['sail-maker', 'deck hand', 'pastry chef', "ship's doctor", 'balloonist', 'night watchman', 'lamp trimmer', 'mail clerk'],
  },
];

// ---- Statement text -------------------------------------------------------------------------

const COLS = ['left', 'middle', 'right'];
const ROWS = ['back', 'middle', 'front'];
const HAT = { none: 'no hat', cap: 'a flat cap', tophat: 'a top hat', beanie: 'a woolly beanie' };
const HOLD = { nothing: 'empty hands', umbrella: 'an umbrella', briefcase: 'a briefcase', flower: 'a flower' };
const NOUN = { coat: 'coat colour', hair: 'hair colour', hat: 'headwear', glasses: 'eyewear', hold: 'what they were carrying' };

function pos(a, v, C) {
  switch (a) {
    case 'coat': return `The ${C} was wearing a ${v} coat.`;
    case 'hair': return `The ${C} had ${v} hair.`;
    case 'hat': return v === 'none' ? `The ${C} wasn't wearing any hat.` : `The ${C} had ${HAT[v]} on.`;
    case 'glasses': return v === 'yes' ? `The ${C} wore glasses.` : `The ${C} wasn't wearing glasses.`;
    default: return v === 'nothing' ? `The ${C}'s hands were empty.` : `The ${C} was carrying ${HOLD[v]}.`;
  }
}
function neg(a, v, C) {
  switch (a) {
    case 'coat': return `The ${C} was not in a ${v} coat.`;
    case 'hair': return `The ${C} did not have ${v} hair.`;
    case 'hat': return v === 'none' ? `The ${C} was wearing some kind of hat.` : `The ${C} was not wearing ${HAT[v]}.`;
    case 'glasses': return v === 'yes' ? `The ${C} wasn't wearing glasses.` : `The ${C} wore glasses.`;
    default: return v === 'nothing' ? `The ${C} was holding something.` : `The ${C} was not carrying ${HOLD[v]}.`;
  }
}
// "someone ..." phrase for a neighbour.
function nbr(a, v) {
  switch (a) {
    case 'coat': return `in a ${v} coat`;
    case 'hair': return `with ${v} hair`;
    case 'hat': return v === 'none' ? 'with no hat' : `in ${HAT[v]}`;
    case 'glasses': return v === 'yes' ? 'wearing glasses' : 'without glasses';
    default: return v === 'nothing' ? 'who was empty-handed' : `holding ${HOLD[v]}`;
  }
}
// Verb phrase for "of the two others, both ...".
function verb(a, v, plural) {
  switch (a) {
    case 'coat': return `wore a ${v} coat`;
    case 'hair': return `had ${v} hair`;
    case 'hat': return v === 'none' ? (plural ? 'were bareheaded' : 'was bareheaded') : `wore ${HAT[v]}`;
    case 'glasses': return v === 'yes' ? 'wore glasses' : 'went without glasses';
    default: return v === 'nothing' ? (plural ? 'were empty-handed' : 'was empty-handed') : `carried ${HOLD[v]}`;
  }
}

const PREFIX = ["I'd swear ", 'I got a good look: ', "I'm certain of it: ", 'Take it from me: ', ''];
const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
const choose = (rng, arr) => arr[Math.floor(rng() * arr.length)];

// ctx: { S (suspects with .short), W (witnesses with .short), C (culprit word), v (victim short), place }
function say(p, ctx, rng) {
  const { S, W, C } = ctx;
  const nm = i => S[i].short;
  const wn = i => W[i].short;
  const pre = () => choose(rng, PREFIX);
  const sentence = txt => { const f = pre(); return f ? f + lowerFirst(txt) : txt; };
  switch (p.t) {
    case 'attr': return sentence(p.neg ? neg(p.a, p.v, C) : pos(p.a, p.v, C));
    case 'who': {
      if (p.neg && p.xs.length === 1) return choose(rng, [
        `It wasn't ${nm(p.xs[0])}. We were together the whole time.`,
        `Leave ${nm(p.xs[0])} out of this. I can vouch for them.`,
        `${nm(p.xs[0])} is innocent. I'd stake my reputation on it.`]);
      if (p.neg) return choose(rng, [
        `Neither ${nm(p.xs[0])} nor ${nm(p.xs[1])} did it. I was with both of them.`,
        `You can cross off ${nm(p.xs[0])} and ${nm(p.xs[1])}. I saw them both elsewhere.`]);
      if (p.xs.length === 1) return choose(rng, [`It was ${nm(p.xs[0])}. No question.`, `Look at ${nm(p.xs[0])}. That's your ${C}.`]);
      return choose(rng, [`It was ${nm(p.xs[0])} or ${nm(p.xs[1])}. One of those two.`, `Look at ${nm(p.xs[0])} and ${nm(p.xs[1])}. It's one of them.`]);
    }
    case 'row': return p.neg ? `The ${C} was not in the ${ROWS[p.k]} row of the photograph.` : `The ${C} was standing in the ${ROWS[p.k]} row of the photograph.`;
    case 'col': {
      const side = p.k === 1 ? 'in the middle column' : `on the ${COLS[p.k]} side`;
      return `The ${C} was ${p.neg ? 'not ' : ''}standing ${side}.`;
    }
    case 'adj': return choose(rng, [`The ${C} was standing right beside ${nm(p.x)}.`, `${nm(p.x)} was right next to the ${C}. Shoulder to shoulder.`]);
    case 'adjattr': return p.neg
      ? `Nobody standing beside the ${C} ${verb(p.a, p.v, false)}.`
      : `The ${C} was standing next to someone ${nbr(p.a, p.v)}.`;
    case 'dir': {
      const t = { left: 'immediately to the left of', right: 'immediately to the right of', behind: 'directly behind', front: 'directly in front of' }[p.d];
      return `The ${C} was standing ${t} ${nm(p.x)}.`;
    }
    case 'same': {
      if (p.neg) return `The ${C}'s ${NOUN[p.a]} was different from ${nm(p.x)}'s.`;
      return `The ${C} had the same ${NOUN[p.a]} as ${nm(p.x)}, but it wasn't ${nm(p.x)}.`;
    }
    case 'line': {
      const where = p.axis === 'row' ? 'row' : 'column';
      const who = p.n === 0 ? 'neither' : p.n === 1 ? 'exactly one' : 'both';
      return `Of the two others in the ${C}'s ${where}, ${who} ${verb(p.a, p.v, p.n === 2)}.`;
    }
    case 'lie': {
      const names = p.ws.map(wn);
      if (p.ws.length === 1) return p.m === 'none'
        ? choose(rng, [`${names[0]} is telling the truth.`, `You can trust ${names[0]}.`])
        : choose(rng, [`${names[0]} is lying to you.`, `Don't believe ${names[0]}.`]);
      const both = `${names[0]} and ${names[1]}`;
      return { any: `At least one of ${both} is lying.`, one: `Exactly one of ${both} is lying.`, all: `${both} are both lying.`, none: `${both} are both telling the truth.` }[p.m];
    }
    default: return '';
  }
}

module.exports = { FIRST, LAST, NOTES, SETTINGS, say };
