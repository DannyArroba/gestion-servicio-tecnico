// Sonidos cortos generados con Web Audio (no necesitan archivos de audio).
// Se pueden apagar desde el panel de notificaciones; la preferencia se guarda en el navegador.
const KEY = 'galaxias_sonido';
let ctx = null;

export const sonidoActivo = () => localStorage.getItem(KEY) !== 'off';
export const setSonidoActivo = (on) => localStorage.setItem(KEY, on ? 'on' : 'off');

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

/** Una nota con ataque rápido y caída suave. */
function nota(ac, { freq, start = 0, dur = 0.18, type = 'sine', vol = 0.12, slideTo }) {
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

const SONIDOS = {
  // Venta guardada, acción correcta: dos notas que suben
  success: (ac) => {
    nota(ac, { freq: 880, dur: 0.14, vol: 0.09 });
    nota(ac, { freq: 1318.5, start: 0.09, dur: 0.22, vol: 0.09 });
  },
  // Error: tono grave que baja
  error: (ac) => {
    nota(ac, { freq: 330, dur: 0.16, type: 'triangle', vol: 0.14 });
    nota(ac, { freq: 247, start: 0.13, dur: 0.24, type: 'triangle', vol: 0.14 });
  },
  // Aviso informativo: un toque suave
  info: (ac) => nota(ac, { freq: 1046.5, dur: 0.2, vol: 0.07 }),
  // Advertencia: dos toques iguales
  warning: (ac) => {
    nota(ac, { freq: 740, dur: 0.12, type: 'triangle', vol: 0.11 });
    nota(ac, { freq: 740, start: 0.16, dur: 0.16, type: 'triangle', vol: 0.11 });
  },
  // Nueva notificación: campanita
  notify: (ac) => {
    nota(ac, { freq: 1567.98, dur: 0.5, vol: 0.07 });
    nota(ac, { freq: 2093, start: 0.11, dur: 0.6, vol: 0.05 });
    nota(ac, { freq: 3135.96, start: 0.11, dur: 0.35, vol: 0.015 });
  },
  // Clic suave (cambio de tema, interruptores)
  tick: (ac) => nota(ac, { freq: 1800, dur: 0.05, vol: 0.04, slideTo: 1200 }),
};

export function playSound(nombre, { force = false } = {}) {
  if (!force && !sonidoActivo()) return;
  try {
    const ac = audio();
    if (ac) (SONIDOS[nombre] || SONIDOS.info)(ac);
  } catch {
    /* el navegador bloqueó el audio: se ignora */
  }
}
