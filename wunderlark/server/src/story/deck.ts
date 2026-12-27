/**
 * Small models drift to the average: a hero, a loss, a lesson. Dealing each pitch its own hand of ordinary, specific things
 * is the cheapest cure. The writer may bend a card but not ignore it.
 */
const WHO = ['school crossing guard', 'piano tuner who is going deaf in one ear', 'night cleaner at an aquarium', 'driving examiner', 'wedding DJ, twice divorced', 'ferry ticket seller', 'taxidermist’s apprentice', 'hotel lost-property clerk', 'retired bus mechanic', 'chess-club treasurer', 'substitute geography teacher', 'funeral florist', 'ice-rink machine driver', 'budget-airline baggage handler', 'village radio presenter with nine listeners', 'dog-show judge', 'parking inspector', 'amateur weather recorder', 'crematorium organist', 'mobile-library driver', 'escape-room actor', 'allotment committee chair', 'swimming instructor for adults', 'motorway café cook', 'puppet repairer', 'speech therapist', 'lighthouse tour guide', 'locksmith on the late shift', 'cake decorator', 'court stenographer'];
const THING = ['a borrowed ladder', 'a jar of foreign coins', 'one left-hand glove', 'a karaoke machine', 'a parking ticket from 1998', 'an answering machine', 'a trophy with the wrong name on it', 'a wedding cake for one', 'a tin of travel sweets', 'a spare house key', 'an umbrella nobody claims', 'a hand-drawn map', 'a crossword with one clue left', 'a very old tortoise', 'a pair of tap shoes', 'a thermos', 'a school photograph', 'a tape measure', 'a jar of pickled eggs', 'a paper aeroplane', 'a hearing-aid battery', 'a birthday badge', 'a rubber stamp', 'a half-finished jumper'];
const WANT = ['get an apology before the last bus', 'return something without being seen', 'win a competition nobody else has entered', 'cancel a party that has already started', 'get someone to stay ten more minutes', 'sell the one thing they can’t replace', 'be recognised by someone who has forgotten them', 'keep a small lie going until Friday', 'get fired', 'finish a stranger’s job', 'stop a statue being unveiled', 'deliver bad news to the wrong person’s house', 'learn one song by tonight', 'get back a compliment they gave away', 'lose on purpose', 'make a very quiet man laugh'];
const SNAG = ['the only witness is enjoying it', 'their replacement turns up early', 'the rules say they need a second signature', 'it’s being livestreamed by their own mother', 'the other person wants exactly the same thing', 'the power cuts out', 'someone mistakes them for a professional', 'the shop closes in four minutes', 'the person they’re avoiding is the only one who can help', 'everyone has been told the wrong day', 'they’re dressed as something', 'it’s the wrong twin', 'they’ve already been thanked for it', 'it has started to rain indoors'];
const pull = <T>(l: T[], n: number, r: () => number) => { const a = [...l]; return Array.from({ length: n }, () => a.splice(Math.floor(r() * a.length), 1)[0]); };
export function deal(n: number, r: () => number = Math.random) { const a = pull(WHO, n, r), b = pull(THING, n, r), c = pull(WANT, n, r), d = pull(SNAG, n, r); return a.map((w, i) => `a ${w} who wants to ${c[i]}. Spare parts, only if they help: ${b[i]}; ${d[i]}`.replace(/^a (?=[aeiou])/, 'an ')); }
const NAMES: Record<string, string[]> = { female: ['Bronagh', 'Philippa', 'Maureen', 'Yewande', 'Rosalind', 'Teodora', 'Hildy', 'Carmela', 'Noor', 'Dilys', 'Agnieszka', 'Winifred', 'Latoya', 'Josefa', 'Pernille', 'Gaynor', 'Ottoline', 'Shabnam'], male: ['Desmond', 'Piotr', 'Gethin', 'Barnaby', 'Olufemi', 'Clive', 'Ruaridh', 'Anselm', 'Terrence', 'Mehmet', 'Lorcan', 'Wendell', 'Ignacio', 'Osman', 'Bartek', 'Hamish', 'Virgil', 'Nikhil'], nonbinary: ['Robin', 'Frankie', 'Perrin', 'Ashby', 'Merrick', 'Sorrel', 'Bryn', 'Teagan'] };
const FAMILY = ['Okafor', 'Pettibone', 'Lindqvist', 'Mulcahy', 'Bhatt', 'Garrity', 'Pascoe', 'Kowalczyk', 'Treadwell', 'Abara', 'Finnegan', 'Osei', 'Crabtree', 'Demir', 'Hollis', 'Quigley'];
export const freshName = (gender: string, taken: string[], r: () => number = Math.random) => { const l = (NAMES[gender] ?? NAMES.nonbinary).filter(n => !taken.some(t => t.includes(n))); return `${l[Math.floor(r() * l.length)] ?? 'Hollis'} ${FAMILY[Math.floor(r() * FAMILY.length)]}`; };

/** Original premises written for Wunderlark: what somebody shouldn't be doing, why you'd forgive them, and how the game changes. A small model can grow one of these; it can't reliably invent one. */
const SEEDS = [
  'A parking inspector tickets the same car every day, because its owner comes out to argue and nobody else talks to them all shift. | The owner has paid for a year of parking.',
  'A piano tuner leaves one note flat on every visit, because then the customer has to call again. | The customer has heard it for years and pays anyway.',
  'A mobile librarian tears the last page out of mysteries, because one widower always comes back to ask how they end. | He brings his own ending, handwritten.',
  'A wedding caterer sits down at table nine as somebody’s cousin, because it’s the only family dinner they get. | The bride asks the cousin to make a speech.',
  'A night-bus driver waits two minutes at an empty stop, because one old passenger used to need the time. | A stranger gets on wearing the passenger’s hat and asks why this bus is always late.',
  'Two rival bakers secretly buy each other’s unsold bread, because neither could stand the street without the other. | Both of them run out of freezer space on the same night.',
  'An amateur weather recorder has invented the readings since the thermometer broke, because their partner likes hearing them at breakfast. | An official comes to give them an award and asks to see the thermometer.',
  'A driving instructor gives their ex a last lesson and doesn’t say the car is sold, because the money is for the ex. | The buyer turns up at the traffic lights.',
  'Someone hides from their own surprise party by pretending to be their twin, because they can’t face being asked how they are. | Everybody finds the twin easier to talk to.',
  'A court stenographer types an apology that nobody said out loud, because she saw the man mouth it. | The judge asks her to read it back.',
  'An office cleaner keeps replacing a dying plant on one desk, because its owner tells the plant about her day. | The owner comes in at night carrying the same plant.',
  'A lift engineer traps two neighbours between floors, because they were best friends until a hedge. | They make up by agreeing that he is the problem.',
  'A karaoke host loses the same man’s request every week, because it was the song at the host’s own wedding. | The man sings it without the music.',
  'A grandmother fails her phone lessons on purpose, because her grown grandson only visits to fix things. | He finds her running a video call for thirty people.',
  'A crematorium organist hides a pop song inside every hymn, because nobody ever listens. | A mourner stays behind and names all of them.',
  'A swimming teacher has taught from the edge for twenty years, because they can’t swim and it got too late to say. | A pupil’s wedding ring goes to the bottom of the deep end.',
  'A dog-show judge gets the dog she had to give away, because nobody else entered would declare it. | The dog drops its routine and sits on her feet.',
  'A motorway cook writes jokes in ketchup for one lorry driver, because he once laughed. | The driver has retired, and his replacement gets the plate.',
  'A lighthouse guide tells visitors a ghost story about his late father, because then somebody says the name every day. | An old visitor says the ghost was much funnier than that.',
  'A lost-property clerk borrows an unclaimed coat for a job interview, because they only own a uniform. | The interviewer recognises the coat.',
  'A locksmith is called to open the flat he was thrown out of, and doesn’t say so, because he wants to see it once more. | The new tenant has kept his chair and wonders who he was.',
  'A village radio presenter reads out letters she wrote herself, because nobody writes in. | A real letter arrives, correcting one of the fake ones.',
  'A chess-club treasurer loses to the new member on purpose, because the hall needs eight members. | The new member has been losing on purpose too.',
  'A taxidermist’s apprentice ruins a customer’s parrot and swaps it, because the customer is due at five. | The customer says he has never looked so much like himself.',
  'A speech therapist rehearses her own break-up using a client’s exercises, because she can’t say it at home. | The client gives her notes.',
  'A funeral florist leaves flowers on a grave nobody visits, because the plot faces her shop. | Somebody leaves her a card: thank you, but fewer lilies.',
  'A hotel clerk checks the same couple in under different names every year, because they asked once and it was fun. | This year only one of them comes, and signs both.',
];
export const seeds = (n: number, r: () => number = Math.random) => pull(SEEDS, n, r).map(x => { const [a, b] = x.split(' | '); return { does: a, until: b }; });
export const shuffle = <T>(l: T[], r: () => number = Math.random) => pull(l, l.length, r);
