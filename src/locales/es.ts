import type { Dict } from './en';

// Draft Spanish. Have a native speaker review it before launch.
const es: Dict = {
  tagline: 'Todas las ideas cuentan. Todos recuperan su dinero.',
  auth: {
    signIn: 'Iniciar sesión', signUp: 'Crear cuenta', email: 'Correo', password: 'Contraseña', name: 'Tu nombre',
    toSignUp: '¿Eres nuevo? Crea una cuenta', toSignIn: '¿Ya tienes cuenta? Inicia sesión',
    checkEmail: 'Revisa tu correo para confirmar tu cuenta y luego vuelve a iniciar sesión.',
    short: 'Usa al menos 6 caracteres en tu contraseña.',
  },
  trips: {
    title: 'Tus viajes', empty: 'Aún no tienes viajes. Crea uno y agrega tu primera parada.', new: 'Viaje nuevo',
    name: 'Nombre del viaje', namePh: 'Vacaciones en México', starts: 'Empieza', ends: 'Termina',
    planned: '{{a}} de {{b}} noches planeadas', over: 'Tus paradas suman {{a}} noches, {{n}} más que el viaje', fits: 'Las {{b}} noches están planeadas', create: 'Crear viaje',
    nights_one: '{{count}} noche', nights_other: '{{count}} noches',
    stops_one: '{{count}} parada', stops_other: '{{count}} paradas', noStops: 'Sin paradas todavía',
    signOut: 'Cerrar sesión', delete: 'Borrar viaje', deleteSure: 'Toca de nuevo para borrar este viaje para siempre',
  },
  tabs: { route: 'Ruta', days: 'Días', ideas: 'Ideas', map: 'Mapa' },
  people: {
    invite: 'Invitar amigos', inviteHelp: 'Envía este enlace. Quien lo abra e inicie sesión se une al viaje.',
    copy: 'Copiar enlace', copied: 'Copiado', share: 'Compartir', you: 'tú', owner: 'organiza', leave: 'Salir de este viaje', leaveSure: 'Toca de nuevo para salir',
  },
  join: { title: 'Uniéndote al viaje…', bad: 'Ese enlace de invitación no funciona. Pide uno nuevo.', signInFirst: 'Inicia sesión o crea una cuenta para unirte al viaje.' },
  ideas: {
    help: 'Todos agregan ideas y votan. Cada quien marca hasta 3 imprescindibles, y turnos justos revisa que todos tengan uno en el plan.',
    titlePh: 'Agrega una idea, como una caminata al amanecer', notePh: 'Por qué vale la pena (opcional)', linkPh: 'Enlace (opcional)',
    anyStop: 'Cualquier parada', pin: 'Agregar idea', vote: 'Votar', must: 'Imprescindible', inPlan: 'En el plan', addPlan: 'Agregar al plan',
    pinnedBy: 'Agregada por {{n}}', mustMax: 'Puedes marcar 3 imprescindibles. Quita uno primero.', needStop: 'Elige una parada para esta idea primero, para saber dónde va.',
    empty: 'Aún no hay ideas. Agrega la primera.', sortVotes: 'Más votos', sortNew: 'Más recientes', sortOpen: 'Aún fuera del plan', allStops: 'Todas las paradas',
    fair: 'Turnos justos', fairSum: '{{a}} de {{b}} personas tienen un imprescindible en el plan.', fairAll: 'Todos tienen un imprescindible en el plan. Bien.',
    fairIn: 'Ya tiene uno', fairWait: 'Esperando', fairNone: 'Sin imprescindibles', say: '{{n}} de sus ideas en el plan', remove: 'Quitar idea', stopFor: 'Parada para esta idea',
  },
  route: {
    help: 'Las paradas van en el orden en que las visitas. Las fechas siguen ese orden, y los tiempos de viaje son estimaciones que puedes cambiar.',
    addStop: 'Agregar parada', addStopPh: 'Busca una ciudad o lugar, como Oaxaca',
    nights: 'Noches', drag: 'Arrastra para reordenar', moveUp: 'Subir', moveDown: 'Bajar', remove: 'Quitar parada', removeSure: 'Toca de nuevo para quitar',
    addPlace: 'Agrega un lugar para visitar', addPlacePh: 'Busca o escribe un lugar',
    addTyped: 'Agregar "{{q}}"', noResults: 'Sin resultados. Igual puedes agregarlo tal cual.', searching: 'Buscando…',
    about: 'aprox.', hours: 'h', estimate: 'estimado', yours: 'tu tiempo', useEstimate: 'Usar estimado ({{h}} h)',
    noEstimate: 'Aún no hay estimado. Agrega el tuyo:', empty: 'Agrega tu primera parada para empezar la ruta.',
    unscheduled: 'Sin día asignado',
  },
  modes: { flight: 'Vuelo', bus: 'Autobús', car: 'Auto', train: 'Tren', ferry: 'Ferry' },
  days: {
    help: 'Cada día del viaje, con la parada donde estás. Asigna lugares a un día para planearlo.',
    day: 'Día {{n}}', noStop: 'Sin parada todavía', travel: 'Día de viaje: {{from}} a {{to}}', nothing: 'Nada planeado todavía',
    pickDay: 'Asignar a un día', unplanned: 'Lugares sin día', none: 'Todos los lugares tienen día.',
    clear: 'Quitar de este día',
  },
  map: { nativeSoon: 'Por ahora el mapa está en la versión web. Llegará a la app de iPhone más adelante.', noCoords: 'Agrega paradas desde la búsqueda para verlas en el mapa.' },
  settings: { language: 'Idioma' },
  common: { cancel: 'Cancelar', save: 'Guardar', back: 'Atrás', error: 'Algo salió mal. Intenta de nuevo.', loading: 'Cargando…', delete: 'Borrar' },
};
export default es;
