/* Capas AR: encapsulado de una petición web en la pila TCP/IP, en realidad aumentada.
   Todo se ejecuta en el navegador: la imagen de la cámara no sale del dispositivo. */

const CAPAS = [
  {
    nombre: 'Aplicación', unidad: 'Mensaje', color: '#2a9d8f',
    texto: 'El navegador escribe la petición HTTP: qué página quiere y a qué servidor. Esto son los datos que las capas de abajo van a transportar.',
    campos: [['Método', '<code>GET</code>'], ['Recurso', '<code>/index.html</code>'], ['Host', '<code>www.um.es</code>'], ['Versión', '<code>HTTP/1.1</code>']],
    nota: 'Usamos HTTP sin cifrar para simplificar. Con HTTPS, el mensaje iría cifrado por TLS antes de llegar a TCP.'
  },
  {
    nombre: 'Transporte', unidad: 'Segmento', color: '#e9c46a',
    texto: 'TCP trata todo el mensaje HTTP como datos y le añade su cabecera. Los puertos indican a qué aplicación va el segmento y los números de secuencia permiten entregar los datos en orden y sin pérdidas.',
    campos: [['Puerto origen', '<code>51000</code> (elegido por el sistema)'], ['Puerto destino', '<code>80</code> (servidor web)'], ['Nº de secuencia', '<code>1</code>'], ['Flags', '<code>PSH, ACK</code>']]
  },
  {
    nombre: 'Red', unidad: 'Datagrama', color: '#f4a261',
    texto: 'IP añade la dirección del ordenador de origen y la del servidor de destino. Con ellas, cada router decide por dónde reenviar el datagrama hasta llegar al servidor.',
    campos: [['IP origen', '<code>192.168.1.34</code> (tu equipo)'], ['IP destino', '<code>203.0.113.10</code> (servidor)'], ['TTL', '<code>64</code> saltos como máximo'], ['Protocolo', '<code>6</code> (TCP)']],
    nota: 'Las direcciones IP son de ejemplo.'
  },
  {
    nombre: 'Enlace', unidad: 'Trama', color: '#e76f51',
    texto: 'Ethernet añade una cabecera y una cola. La MAC de destino no es la del servidor, sino la del router de tu red, que es el siguiente salto. La cola sirve para detectar errores en la transmisión.',
    campos: [['MAC origen', '<code>3c:52:82:1a:4f:07</code> (tu equipo)'], ['MAC destino', '<code>a4:91:b1:0c:22:e8</code> (router)'], ['Tipo', '<code>0x0800</code> (IPv4)'], ['Cola (FCS)', 'Código CRC-32 para detectar errores']],
    nota: 'Las direcciones MAC son de ejemplo.'
  },
  {
    nombre: 'Física', unidad: 'Bits', color: '#6a4c93',
    texto: 'La trama completa se convierte en una secuencia de bits y se envía como señal: impulsos eléctricos por el cable, luz por la fibra u ondas de radio por Wi-Fi.',
    campos: [['Medio', 'Cable de par trenzado (Ethernet)'], ['Qué viaja', 'Toda la trama, bit a bit']]
  }
];

const PREGUNTAS = [
  {
    q: '¿Qué capa añade los números de puerto?',
    ops: ['Aplicación', 'Transporte', 'Red', 'Enlace'], ok: 1,
    exp: 'TCP (capa de transporte) añade el puerto de origen y el de destino para identificar las aplicaciones.'
  },
  {
    q: 'Cuando la trama sale de tu equipo, ¿qué dirección MAC de destino lleva?',
    ops: ['La del servidor web', 'La del router de tu red', 'La del switch', 'Ninguna, la pone el router'], ok: 1,
    exp: 'La MAC de destino es la del siguiente salto, es decir, el router. La dirección del servidor va en la cabecera IP.'
  },
  {
    q: '¿Cómo se llama la unidad de datos de la capa de red?',
    ops: ['Segmento', 'Datagrama', 'Trama', 'Mensaje'], ok: 1,
    exp: 'En la capa de red hablamos de datagramas. El segmento es de transporte y la trama, de enlace.'
  }
];

const $ = (id) => document.getElementById(id);
const escena = $('escena');
const paquete = $('paquete');
const bits = $('bits');
let capa = 0;          // índice de la capa visible (0..4)
let pausado = false;
let temporizadorPerdida = null;
let pregunta = 0;
let aciertos = 0;

/* ---------- Pantallas ---------- */
function mostrarPantalla(id) {
  // id === null → vista de RA (solo el HUD sobre la cámara)
  document.querySelectorAll('.pantalla').forEach((p) => p.classList.toggle('activa', p.id === id));
  $('hud').hidden = id !== null;
}
function sistemaAR() { return escena.systems['mindar-image-system']; }

let camaraLista = false;
let temporizadorCamara = null;
function arrancarAR() {
  mostrarPantalla(null);
  camaraLista = false;
  ponerEstado('buscando', 'Abriendo la cámara…');
  clearTimeout(temporizadorCamara);
  temporizadorCamara = setTimeout(() => {
    if (!camaraLista) ponerEstado('perdida', 'La cámara no responde. Recarga la página y vuelve a probar.');
  }, 10000);
  const go = () => sistemaAR().start();
  if (escena.hasLoaded) go(); else escena.addEventListener('loaded', go, { once: true });
}
function pararAR() {
  try { sistemaAR().stop(); } catch (e) { /* aún no había arrancado */ }
  document.querySelectorAll('body > video').forEach((v) => v.remove());
}

$('btn-empezar').addEventListener('click', () => { reiniciarRecorrido(); arrancarAR(); });
$('btn-reintentar').addEventListener('click', () => mostrarPantalla('inicio'));
// MindAR avisa cuando la cámara ya está funcionando y empieza a buscar la tarjeta
escena.addEventListener('arReady', () => {
  camaraLista = true;
  clearTimeout(temporizadorCamara);
  const v = document.querySelector('body > video');
  if (v) { v.setAttribute('playsinline', ''); v.muted = true; v.play().catch(() => {}); }
  ponerEstado('buscando', 'Cámara activa · Buscando la tarjeta…');
});
escena.addEventListener('arError', () => { pararAR(); $('hud').hidden = true; mostrarPantalla('ayuda'); });

/* ---------- Estado de la detección (heurística 1: visibilidad del estado) ---------- */
function ponerEstado(clase, texto) {
  const e = $('estado');
  e.className = 'estado ' + clase;
  e.textContent = texto;
}
const objetivo = $('objetivo');
objetivo.addEventListener('targetFound', () => {
  clearTimeout(temporizadorPerdida);
  ponerEstado('detectada', 'Tarjeta detectada');
});
objetivo.addEventListener('targetLost', () => {
  clearTimeout(temporizadorPerdida);
  // Esperamos un segundo antes de avisar, para no alarmar por pérdidas momentáneas
  temporizadorPerdida = setTimeout(() => ponerEstado('perdida', 'Vuelve a apuntar a la tarjeta'), 1000);
});

/* ---------- Construcción del paquete 3D ---------- */
// Medidas en unidades de la tarjeta (ancho de la tarjeta = 1)
const DATOS = { x0: -0.08, x1: 0.08, h: 0.08 };
const CAB = 0.06;   // ancho de cada cabecera
const COLA = 0.04;  // ancho de la cola de Ethernet
const MARGEN = 0.014;

function caja(parent, { x0, x1, h, color, opacidad = 1, capaIdx, clase = true }) {
  const b = document.createElement('a-box');
  b.setAttribute('position', `${(x0 + x1) / 2} 0 0`);
  b.setAttribute('width', x1 - x0);
  b.setAttribute('height', h);
  b.setAttribute('depth', h);
  b.setAttribute('material', opacidad < 1
    ? `color: ${color}; opacity: ${opacidad}; transparent: true; side: double; depthWrite: false`
    : `color: ${color}; roughness: 0.6`);
  if (clase) { b.classList.add('clicable'); b.dataset.capa = capaIdx; }
  b.setAttribute('scale', '0.01 0.01 0.01');
  b.setAttribute('animation__aparece', 'property: scale; to: 1 1 1; dur: 450; easing: easeOutBack');
  parent.appendChild(b);
  return b;
}

function construirPaquete(hasta) {
  paquete.innerHTML = '';
  // Capa 0: mensaje HTTP (los datos)
  caja(paquete, { ...DATOS, color: CAPAS[0].color, capaIdx: 0 });
  let izq = DATOS.x0, der = DATOS.x1, h = DATOS.h;
  for (let k = 1; k <= Math.min(hasta, 3); k++) {
    const c = CAPAS[k].color;
    caja(paquete, { x0: izq - CAB, x1: izq, h, color: c, capaIdx: k });               // cabecera
    if (k === 3) caja(paquete, { x0: der, x1: der + COLA, h, color: c, capaIdx: k });  // cola Ethernet
    izq -= CAB; if (k === 3) der += COLA;
    h += 2 * MARGEN;
    caja(paquete, { x0: izq - MARGEN, x1: der + MARGEN, h, color: c, opacidad: 0.22, capaIdx: k, clase: false }); // envoltorio
  }
  // Centramos el paquete sobre el router (escala 0.7 para que quepa en pantalla en vertical)
  paquete.setAttribute('position', `${-0.7 * (izq + der) / 2} 0.04 0.12`);
  paquete.setAttribute('scale', '0.7 0.7 0.7');
}

function construirBits() {
  bits.innerHTML = '';
  const patron = '0100011101';
  [...patron].forEach((b, i) => {
    const s = document.createElement('a-box');
    s.setAttribute('width', 0.018); s.setAttribute('height', 0.018); s.setAttribute('depth', 0.018);
    s.setAttribute('position', `${i * 0.024} 0 0`);
    s.setAttribute('material', `color: ${b === '1' ? '#6a4c93' : '#d8cdea'}`);
    bits.appendChild(s);
  });
}
construirBits();

function actualizarBits(visibles) {
  bits.setAttribute('visible', visibles);
  bits.removeAttribute('animation__flujo');
  if (visibles) {
    // Los bits salen del paquete hacia la derecha, por debajo de él
    bits.setAttribute('position', '-0.12 -0.06 0.12');
    bits.setAttribute('animation__flujo',
      'property: position; from: -0.12 -0.06 0.12; to: 0.04 -0.06 0.12; dur: 1800; loop: true; easing: linear; pauseEvents: pausar; resumeEvents: reanudar');
    if (pausado) setTimeout(() => bits.emit('pausar'), 0);
  }
}

/* ---------- Navegación por capas (heurística 3: control y libertad) ---------- */
function mostrarCapa(i) {
  capa = i;
  construirPaquete(i);
  actualizarBits(i === 4);
  $('capa-actual').textContent = `Capa ${i + 1} de 5 · ${CAPAS[i].nombre} (${CAPAS[i].unidad.toLowerCase()})`;
  $('btn-anterior').disabled = i === 0;
  $('btn-siguiente').textContent = i === 4 ? 'Preguntas ›' : 'Siguiente ›';
  $('btn-siguiente').setAttribute('aria-label', i === 4 ? 'Ir al cuestionario' : 'Capa siguiente');
  cerrarFicha();
}
function reiniciarRecorrido() {
  if (pausado) alternarPausa();
  mostrarCapa(0);
}
$('btn-anterior').addEventListener('click', () => { if (capa > 0) mostrarCapa(capa - 1); });
$('btn-siguiente').addEventListener('click', () => {
  if (capa < 4) mostrarCapa(capa + 1);
  else { pararAR(); $('hud').hidden = true; empezarCuestionario(); }
});
$('btn-reiniciar').addEventListener('click', reiniciarRecorrido);

function alternarPausa() {
  pausado = !pausado;
  paquete.emit(pausado ? 'pausar' : 'reanudar');
  bits.emit(pausado ? 'pausar' : 'reanudar');
  const b = $('btn-pausa');
  b.textContent = pausado ? '▶' : '❚❚';
  b.setAttribute('aria-label', pausado ? 'Reanudar animación' : 'Pausar animación');
}
$('btn-pausa').addEventListener('click', alternarPausa);

/* ---------- Ficha de cabecera (texto siempre en pantalla, no flotando en la escena) ---------- */
function abrirFicha(i) {
  const c = CAPAS[i];
  $('ficha-color').style.background = c.color;
  $('ficha-titulo').textContent = `${c.nombre}: ${i === 0 ? 'mensaje HTTP' : i === 4 ? 'transmisión de bits' : 'cabecera ' + ['', 'TCP', 'IP', 'Ethernet'][i]}`;
  $('ficha-texto').textContent = c.texto + (c.nota ? ' ' + c.nota : '');
  $('ficha-campos').innerHTML = c.campos.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  $('ficha').hidden = false;
}
function cerrarFicha() { $('ficha').hidden = true; }
$('btn-cabecera').addEventListener('click', () => abrirFicha(capa));
$('btn-cerrar-ficha').addEventListener('click', cerrarFicha);
// Tocar una caja del paquete abre la ficha de su capa
escena.addEventListener('click', (ev) => {
  const el = ev.target;
  if (el && el.classList && el.classList.contains('clicable')) abrirFicha(Number(el.dataset.capa));
});

/* ---------- Cuestionario ---------- */
function empezarCuestionario() {
  pregunta = 0; aciertos = 0;
  mostrarPantalla('cuestionario');
  pintarPregunta();
}
function pintarPregunta() {
  const p = PREGUNTAS[pregunta];
  $('quiz-progreso').textContent = `Pregunta ${pregunta + 1} de ${PREGUNTAS.length}`;
  $('t-quiz').textContent = p.q;
  $('quiz-feedback').textContent = '';
  $('btn-quiz-sig').hidden = true;
  const cont = $('quiz-opciones');
  cont.innerHTML = '';
  p.ops.forEach((texto, i) => {
    const b = document.createElement('button');
    b.className = 'btn';
    b.textContent = texto;
    b.addEventListener('click', () => responder(i));
    cont.appendChild(b);
  });
}
function responder(i) {
  const p = PREGUNTAS[pregunta];
  const botones = [...$('quiz-opciones').children];
  botones.forEach((b, j) => {
    b.disabled = true;
    if (j === p.ok) b.classList.add('correcta');
    else if (j === i) b.classList.add('incorrecta');
  });
  if (i === p.ok) aciertos++;
  $('quiz-feedback').textContent = (i === p.ok ? '¡Correcto! ' : 'No es correcto. ') + p.exp;
  const sig = $('btn-quiz-sig');
  sig.textContent = pregunta === PREGUNTAS.length - 1 ? 'Ver resultado' : 'Siguiente';
  sig.hidden = false;
  sig.focus();
}
$('btn-quiz-sig').addEventListener('click', () => {
  if (pregunta < PREGUNTAS.length - 1) { pregunta++; pintarPregunta(); }
  else mostrarResultado();
});

/* ---------- Resultado ---------- */
function mostrarResultado() {
  mostrarPantalla('resultado');
  $('res-texto').textContent = `${aciertos} / ${PREGUNTAS.length}`;
  $('res-msg').textContent = aciertos === PREGUNTAS.length
    ? '¡Perfecto! Has entendido cómo se encapsula un mensaje.'
    : 'Repite el recorrido y fíjate en la cabecera que añade cada capa.';
}
$('btn-repetir').addEventListener('click', () => { reiniciarRecorrido(); arrancarAR(); });
$('btn-salir').addEventListener('click', () => mostrarPantalla('inicio'));

// Estado inicial
$('hud').hidden = true;
mostrarCapa(0);
