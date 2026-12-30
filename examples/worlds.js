// Five fictional decision worlds. Each deliberately leaves some answers open.
const garden = {
  title: 'The Moon Garden',
  description: 'Four observations from a mysterious greenhouse. A seed may bloom or sleep. You have seen what happened, but you have not been told the rule.',
  variables: [
    { id: 'moon', label: 'Moon', values: ['full', 'new'] },
    { id: 'soil', label: 'Soil', values: ['damp', 'dry'] },
    { id: 'seed', label: 'Seed', values: ['silver', 'gold', 'glass'] },
  ],
  outcome: { label: 'What happens?', values: ['Blooms', 'Sleeps'] },
  examples: [
    { input: { moon: 'full', soil: 'damp', seed: 'silver' }, outcome: 'Blooms' },
    { input: { moon: 'full', soil: 'dry', seed: 'silver' }, outcome: 'Sleeps' },
    { input: { moon: 'new', soil: 'damp', seed: 'gold' }, outcome: 'Blooms' },
    { input: { moon: 'new', soil: 'dry', seed: 'glass' }, outcome: 'Sleeps' },
  ],
  settings: { maxLiterals: 3 },
};
const museum = {
  title: 'The Midnight Museum',
  description: 'A fictional museum opens hidden rooms at night. Its strange curator has left four entries in a notebook. Which rule explains the doors?',
  variables: [
    { id: 'key', label: 'Token', values: ['brass', 'paper'] },
    { id: 'bell', label: 'Bell rang?', values: ['yes', 'no'] },
    { id: 'room', label: 'Room', values: ['maps', 'clocks', 'stars'] },
  ],
  outcome: { label: 'Hidden door', values: ['Opens', 'Stays shut'] },
  examples: [
    { input: { key: 'brass', bell: 'yes', room: 'maps' }, outcome: 'Opens' },
    { input: { key: 'paper', bell: 'no', room: 'maps' }, outcome: 'Stays shut' },
    { input: { key: 'brass', bell: 'yes', room: 'clocks' }, outcome: 'Opens' },
    { input: { key: 'paper', bell: 'yes', room: 'stars' }, outcome: 'Opens' },
  ],
  settings: { maxLiterals: 3 },
};
const workshop = {
  title: 'The Toy Workshop',
  description: 'A toy workshop can print a special sticker or skip it. These examples are the entire fictional spec. Which question is missing?',
  variables: [
    { id: 'size', label: 'Toy size', values: ['small', 'large'] },
    { id: 'gift', label: 'Gift wrapped?', values: ['yes', 'no'] },
    { id: 'shape', label: 'Shape', values: ['star', 'cube'] },
    { id: 'paint', label: 'Painted?', values: ['yes', 'no'] },
  ],
  outcome: { label: 'Sticker?', values: ['Print', 'Skip'] },
  examples: [
    { input: { size: 'small', gift: 'yes', shape: 'star', paint: 'yes' }, outcome: 'Print' },
    { input: { size: 'large', gift: 'no', shape: 'cube', paint: 'no' }, outcome: 'Skip' },
    { input: { size: 'large', gift: 'yes', shape: 'cube', paint: 'yes' }, outcome: 'Print' },
    { input: { size: 'small', gift: 'no', shape: 'star', paint: 'no' }, outcome: 'Skip' },
  ],
  settings: { maxLiterals: 3 },
};
const ferry = {
  title: 'The Ferry of Forgotten Things',
  description: 'At dusk, lost objects queue for a crossing. A ticket clerk suspects that the river listens for a sound. The boatman blames the ink. Which passenger would settle their argument?',
  variables: [
    { id: 'object', label: 'Passenger', values: ['key', 'watch', 'shell'] },
    { id: 'voice', label: 'Sound', values: ['ringing', 'silent'] },
    { id: 'ink', label: 'Ticket ink', values: ['blue', 'rust'] },
  ],
  outcome: { label: 'Does the ferry stop?', values: ['Boards', 'Waits'] },
  examples: [
    { input: { object: 'key', voice: 'ringing', ink: 'blue' }, outcome: 'Boards' },
    { input: { object: 'shell', voice: 'silent', ink: 'rust' }, outcome: 'Waits' },
    { input: { object: 'watch', voice: 'ringing', ink: 'blue' }, outcome: 'Boards' },
    { input: { object: 'key', voice: 'silent', ink: 'rust' }, outcome: 'Waits' },
  ],
  settings: { maxLiterals: 2 },
};
const post = {
  title: 'The Cloud Post',
  description: 'A rooftop post office sends letters by balloon. Two dawn launches suggest a simple timetable, until a night delivery slips through. Is the exception in the envelope or the weather?',
  variables: [
    { id: 'hour', label: 'Departure', values: ['dawn', 'night'] },
    { id: 'wind', label: 'Wind', values: ['north', 'south', 'still'] },
    { id: 'seal', label: 'Wax seal', values: ['sun', 'owl'] },
  ],
  outcome: { label: 'What does the postmaster do?', values: ['Launch', 'Hold'] },
  examples: [
    { input: { hour: 'dawn', wind: 'north', seal: 'sun' }, outcome: 'Launch' },
    { input: { hour: 'dawn', wind: 'south', seal: 'owl' }, outcome: 'Launch' },
    { input: { hour: 'night', wind: 'still', seal: 'owl' }, outcome: 'Launch' },
    { input: { hour: 'night', wind: 'north', seal: 'sun' }, outcome: 'Hold' },
    { input: { hour: 'night', wind: 'south', seal: 'sun' }, outcome: 'Hold' },
  ],
  settings: { maxLiterals: 3 },
};
export const SAMPLES = [
  { id: 'garden', world: garden, icon: '☾' },
  { id: 'museum', world: museum, icon: '◇' },
  { id: 'workshop', world: workshop, icon: '✧' },
  { id: 'ferry', world: ferry, icon: '⚓' },
  { id: 'post', world: post, icon: '✉' },
];
