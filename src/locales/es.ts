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
  tabs: { route: 'Ruta', days: 'Días', map: 'Mapa' },
  route: {
    help: 'Las paradas van en el orden en que las visitas. Las fechas siguen ese orden, y los tiempos de viaje son estimaciones que puedes cambiar.',
    addStop: 'Agregar parada', addStopPh: 'Busca una ciudad o lugar, como Oaxaca',
    nights: 'Noches', moveUp: 'Subir', moveDown: 'Bajar', remove: 'Quitar parada', removeSure: 'Toca de nuevo para quitar',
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
