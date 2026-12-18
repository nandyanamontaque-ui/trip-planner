// Every word the app shows lives here (and in es.ts). Never type text straight into a screen.
const en = {
  tagline: "Everyone's ideas heard. Everyone paid back.",
  auth: {
    signIn: 'Sign in', signUp: 'Create account', email: 'Email', password: 'Password', name: 'Your first name',
    toSignUp: "New here? Create an account", toSignIn: 'Already have an account? Sign in',
    checkEmail: 'Check your email to confirm your account, then come back and sign in.',
    short: 'Use at least 6 characters for your password.',
  },
  trips: {
    title: 'Your trips', empty: 'No trips yet. Start one and add your first stop.', new: 'New trip',
    name: 'Trip name', namePh: 'Spring break in Mexico', starts: 'Starts', ends: 'Ends',
    planned: '{{a}} of {{b}} nights planned', over: 'Your stops add up to {{a}} nights, {{n}} more than the trip', fits: 'All {{b}} nights planned', create: 'Create trip',
    nights_one: '{{count}} night', nights_other: '{{count}} nights',
    stops_one: '{{count}} stop', stops_other: '{{count}} stops', noStops: 'No stops yet',
    signOut: 'Sign out', delete: 'Delete trip', deleteSure: 'Tap again to delete this trip for good',
  },
  tabs: { route: 'Route', days: 'Days', ideas: 'Ideas', map: 'Map' },
  people: {
    invite: 'Invite friends', inviteHelp: 'Send this link. Anyone who opens it and signs in joins this trip.',
    copy: 'Copy link', copied: 'Copied', share: 'Share', you: 'you', owner: 'planner', leave: 'Leave this trip', leaveSure: 'Tap again to leave',
  },
  join: { title: 'Joining the trip…', bad: "That invite link doesn't work. Ask for a new one.", signInFirst: 'Sign in or create an account to join the trip.' },
  ideas: {
    help: 'Everyone pins ideas and votes. Star up to 3 must-dos each, and fair picks checks that everyone gets one into the plan.',
    titlePh: 'Pin an idea, like a sunrise hike', notePh: "Why it's worth it (optional)", linkPh: 'Link (optional)',
    anyStop: 'Any stop', pin: 'Pin idea', vote: 'Vote', must: 'Must-do', inPlan: 'In the plan', addPlan: 'Add to plan',
    pinnedBy: 'Pinned by {{n}}', mustMax: 'You can star 3 must-dos. Unstar one first.', needStop: 'Pick a stop for this idea first, so it knows where to go.',
    empty: 'No ideas yet. Pin the first one.', sortVotes: 'Most votes', sortNew: 'Newest', sortOpen: 'Not in plan yet', allStops: 'All stops',
    fair: 'Fair picks', fairSum: '{{a}} of {{b}} people have a must-do in the plan.', fairAll: 'Everyone has a must-do in the plan. Nice.',
    fairIn: 'Got one in', fairWait: 'Waiting', fairNone: 'No must-dos yet', say: '{{n}} of their ideas in the plan', remove: 'Remove idea', stopFor: 'Stop for this idea',
  },
  route: {
    help: 'Stops go in the order you visit them. Dates follow the order, and travel times are rough guesses you can change.',
    addStop: 'Add a stop', addStopPh: 'Search a city or place, like Oaxaca',
    nights: 'Nights', drag: 'Drag to reorder', moveUp: 'Move up', moveDown: 'Move down', remove: 'Remove stop', removeSure: 'Tap again to remove',
    addPlace: 'Add a place to visit', addPlacePh: 'Search or type a place',
    addTyped: 'Add "{{q}}"', noResults: 'No matches. You can still add it as typed.', searching: 'Searching…',
    about: 'about', hours: 'h', estimate: 'estimate', yours: 'your time', useEstimate: 'Use estimate ({{h}} h)',
    noEstimate: 'No estimate yet. Add your own:', empty: 'Add your first stop to start the route.',
    unscheduled: 'Not on a day yet',
  },
  modes: { flight: 'Flight', bus: 'Bus', car: 'Car', train: 'Train', ferry: 'Ferry' },
  days: {
    help: 'Each day of the trip, with the stop you are in. Put places on a day to plan it.',
    day: 'Day {{n}}', noStop: 'No stop yet', travel: 'Travel day: {{from}} to {{to}}', nothing: 'Nothing planned yet',
    pickDay: 'Put on a day', unplanned: 'Places not on a day yet', none: 'Every place is on a day.',
    clear: 'Take off this day',
  },
  map: { nativeSoon: 'The map is on the web version for now. It comes to the iPhone app later.', noCoords: 'Add stops from search so they show up on the map.' },
  settings: { language: 'Language' },
  common: { cancel: 'Cancel', save: 'Save', back: 'Back', error: 'Something went wrong. Try again.', loading: 'Loading…', delete: 'Delete' },
};
export default en;
export type Dict = typeof en;
