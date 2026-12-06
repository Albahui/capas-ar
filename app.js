/* Capas AR: encapsulado de una petición web en la pila TCP/IP, en realidad aumentada.
   Todo se ejecuta en el navegador: la imagen de la cámara no sale del dispositivo. */

const CAPAS = [
  {
    nombre: 'Aplicación', unidad: 'Mensaje', color: '#2a9d8f', corto: 'Aplic.', etiqueta: 'Datos HTTP',
    resumen: 'El navegador escribe la petición de la página. Estos son los datos que hay que enviar.',
    datos: [['Pide', '<code>GET /index.html</code>'], ['A', '<code>www.um.es</code>']],
    texto: 'El navegador escribe la petición HTTP: qué página quiere y a qué servidor. Esto son los datos que las capas de abajo van a transportar.',
    campos: [['Método', '<code>GET</code>'], ['Recurso', '<code>/index.html</code>'], ['Host', '<code>www.um.es</code>'], ['Versión', '<code>HTTP/1.1</code>']],
    nota: 'Usamos HTTP sin cifrar para simplificar. Con HTTPS, el mensaje iría cifrado por TLS antes de llegar a TCP.'
  },
  {
    nombre: 'Transporte', unidad: 'Segmento', color: '#e9c46a', corto: 'Transp.', etiqueta: 'TCP',
    resumen: 'TCP envuelve el mensaje y añade los puertos, que indican a qué aplicación va.',
    datos: [['Puertos', '<code>51000 → 80</code>'], ['Garantiza', 'orden y sin pérdidas']],
    texto: 'TCP trata todo el mensaje HTTP como datos y le añade su cabecera. Los puertos indican a qué aplicación va el segmento y los números de secuencia permiten entregar los datos en orden y sin pérdidas.',
    campos: [['Puerto origen', '<code>51000</code> (elegido por el sistema)'], ['Puerto destino', '<code>80</code> (servidor web)'], ['Nº de secuencia', '<code>1</code>'], ['Flags', '<code>PSH, ACK</code>']]
  },
  {
    nombre: 'Red', unidad: 'Datagrama', color: '#f4a261', corto: 'Red', etiqueta: 'IP',
    resumen: 'IP envuelve el segmento y añade las direcciones de tu equipo y del servidor.',
    datos: [['De', '<code>192.168.1.34</code>'], ['A', '<code>203.0.113.10</code>']],
    texto: 'IP añade la dirección del ordenador de origen y la del servidor de destino. Con ellas, cada router decide por dónde reenviar el datagrama hasta llegar al servidor.',
    campos: [['IP origen', '<code>192.168.1.34</code> (tu equipo)'], ['IP destino', '<code>203.0.113.10</code> (servidor)'], ['TTL', '<code>64</code> saltos como máximo'], ['Protocolo', '<code>6</code> (TCP)']],
    nota: 'Las direcciones IP son de ejemplo.'
  },
  {
    nombre: 'Enlace', unidad: 'Trama', color: '#e76f51', corto: 'Enlace', etiqueta: 'ETH', cola: 'FCS',
    resumen: 'Ethernet añade cabecera y cola. Ojo: la MAC de destino es la del router, no la del servidor.',
    datos: [['MAC destino', 'router (siguiente salto)'], ['Cola', 'detecta errores']],
    texto: 'Ethernet añade una cabecera y una cola. La MAC de destino no es la del servidor, sino la del router de tu red, que es el siguiente salto. La cola sirve para detectar errores en la transmisión.',
    campos: [['MAC origen', '<code>3c:52:82:1a:4f:07</code> (tu equipo)'], ['MAC destino', '<code>a4:91:b1:0c:22:e8</code> (router)'], ['Tipo', '<code>0x0800</code> (IPv4)'], ['Cola (FCS)', 'Código CRC-32 para detectar errores']],
    nota: 'Las direcciones MAC son de ejemplo.'
  },
  {
    nombre: 'Física', unidad: 'Bits', color: '#6a4c93', corto: 'Física',
    resumen: 'La trama completa sale por el cable convertida en bits: unos y ceros como señal eléctrica.',
    datos: [['Viaja', 'toda la trama, bit a bit']],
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
  // MindAR solo emite targetFound si el objetivo estaba oculto: lo ocultamos al parar
  // para que, al volver a entrar, se vuelva a avisar de que se ha detectado la tarjeta
  $('objetivo').object3D.visible = false;
  clearTimeout(temporizadorPerdida);
  document.querySelectorAll('body > video').forEach((v) => v.remove());
}

$('btn-empezar').addEventListener('click', () => { reiniciarRecorrido(); arrancarAR(); });
$('btn-reintentar').addEventListener('click', () => mostrarPantalla('inicio'));
// MindAR avisa cuando la cámara ya está funcionando y empieza a buscar la tarjeta
escena.addEventListener('arReady', () => {
  camaraLista = true;
  clearTimeout(temporizadorCamara);
  // Justo antes de empezar a procesar la cámara: el objetivo empieza oculto,
  // así MindAR avisará con targetFound en cuanto vea la tarjeta (también al repetir)
  $('objetivo').object3D.visible = false;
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

// Etiqueta de texto dibujada en un canvas local (sin cargar fuentes de internet)
function texturaTexto(texto, ancho, alto, fondo, tinta) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = Math.max(64, Math.round(512 * alto / ancho));
  const g = cv.getContext('2d');
  g.fillStyle = fondo; g.fillRect(0, 0, cv.width, cv.height);
  let tam = cv.height * 0.62;
  g.font = `700 ${tam}px system-ui, -apple-system, sans-serif`;
  while (g.measureText(texto).width > cv.width * 0.88 && tam > 10) { tam -= 2; g.font = `700 ${tam}px system-ui, -apple-system, sans-serif`; }
  g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(texto, cv.width / 2, cv.height / 2 + tam * 0.04);
  return cv.toDataURL('image/png');
}
const TINTA_OSCURA = ['#e9c46a', '#f4a261'];

function etiqueta(caja, texto, ancho, h, color) {
  const alto = Math.min(h * 0.42, ancho * 0.55);
  const tinta = TINTA_OSCURA.includes(color) ? '#14213d' : '#ffffff';
  const pl = document.createElement('a-plane');
  pl.setAttribute('width', ancho * 0.9);
  pl.setAttribute('height', alto);
  pl.setAttribute('position', `0 0 ${h / 2 + 0.002}`);
  pl.setAttribute('material', { shader: 'flat', src: texturaTexto(texto, ancho * 0.9, alto, color, tinta), transparent: false });
  pl.classList.add('clicable');
  pl.dataset.capa = caja.dataset.capa;
  caja.appendChild(pl);
}

function caja(parent, { x0, x1, h, color, opacidad = 1, capaIdx, clase = true, nueva = false, texto = null }) {
  const b = document.createElement('a-box');
  const x = (x0 + x1) / 2;
  b.setAttribute('position', `${x} 0 0`);
  b.setAttribute('width', x1 - x0);
  b.setAttribute('height', h);
  b.setAttribute('depth', h);
  b.dataset.capa = capaIdx;
  if (opacidad < 1) {
    b.setAttribute('material', { color, opacity: nueva ? 0 : opacidad, transparent: true, side: 'double', depthWrite: false });
    // El envoltorio aparece poco a poco, después de que entre la cabecera
    if (nueva) b.setAttribute('animation__envuelve', `property: components.material.material.opacity; from: 0; to: ${opacidad}; dur: 700; delay: 450; easing: easeOutQuad`);
  } else {
    b.setAttribute('material', { color, roughness: 0.6 });
    if (nueva && capaIdx === 0) {
      b.setAttribute('scale', '0.01 0.01 0.01');
      b.setAttribute('animation__aparece', 'property: scale; to: 1 1 1; dur: 450; easing: easeOutBack');
    } else if (nueva) {
      // La cabecera nueva entra deslizándose desde fuera del paquete
      const desde = capaIdx === 3 && x > 0 ? x + 0.15 : x - 0.15;
      b.setAttribute('position', `${desde} 0 0`);
      b.setAttribute('animation__entra', `property: position; from: ${desde} 0 0; to: ${x} 0 0; dur: 550; easing: easeOutCubic`);
    }
  }
  if (clase) b.classList.add('clicable');
  parent.appendChild(b);
  if (texto) etiqueta(b, texto, x1 - x0, h, color);
  return b;
}

function construirPaquete(hasta) {
  paquete.innerHTML = '';
  // Capa 0: mensaje HTTP (los datos)
  caja(paquete, { ...DATOS, color: CAPAS[0].color, capaIdx: 0, nueva: hasta === 0, texto: CAPAS[0].etiqueta });
  let izq = DATOS.x0, der = DATOS.x1, h = DATOS.h;
  for (let k = 1; k <= Math.min(hasta, 3); k++) {
    const c = CAPAS[k].color, nueva = k === hasta;
    caja(paquete, { x0: izq - CAB, x1: izq, h, color: c, capaIdx: k, nueva, texto: CAPAS[k].etiqueta });              // cabecera
    if (k === 3) caja(paquete, { x0: der, x1: der + COLA, h, color: c, capaIdx: k, nueva, texto: CAPAS[k].cola });  // cola Ethernet
    izq -= CAB; if (k === 3) der += COLA;
    h += 2 * MARGEN;
    caja(paquete, { x0: izq - MARGEN, x1: der + MARGEN, h, color: c, opacidad: 0.22, capaIdx: k, clase: false, nueva }); // envoltorio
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
// Pila de capas en la barra superior: se puede tocar para saltar a una capa
CAPAS.forEach((c, i) => {
  const b = document.createElement('button');
  b.textContent = c.corto;
  b.style.setProperty('--c', c.color);
  b.setAttribute('aria-label', `Ir a la capa ${i + 1}: ${c.nombre}`);
  b.addEventListener('click', () => mostrarCapa(i));
  $('pila').appendChild(b);
});

function pintarResumen(i) {
  const c = CAPAS[i], r = $('resumen');
  r.style.setProperty('--c', c.color);
  $('resumen-texto').textContent = c.resumen;
  $('resumen-datos').innerHTML = c.datos.map(([k, v]) => `<span class="chip"><b>${k}:</b> ${v}</span>`).join('');
  r.classList.remove('entra'); void r.offsetWidth; r.classList.add('entra');
}

function mostrarCapa(i) {
  capa = i;
  construirPaquete(i);
  actualizarBits(i === 4);
  $('capa-actual').textContent = `Capa ${i + 1} de 5 · ${CAPAS[i].nombre} (${CAPAS[i].unidad.toLowerCase()})`;
  [...$('pila').children].forEach((b, j) => {
    b.className = j < i ? 'hecha' : j === i ? 'actual' : 'pendiente';
    b.setAttribute('aria-current', j === i ? 'step' : 'false');
  });
  pintarResumen(i);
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
  $('resumen').hidden = true;
  $('resumen-pista').hidden = true;
}
// Ayuda dentro de la vista de RA (heurística 10): reutiliza el panel de la ficha
function abrirAyuda() {
  $('ficha-color').style.background = '#1d3557';
  $('ficha-titulo').textContent = 'Cómo se usa';
  $('ficha-texto').textContent = 'Apunta con el móvil a la tarjeta del router. Sobre ella verás el paquete, y cada capa le añade un bloque nuevo.';
  $('ficha-campos').innerHTML = [
    ['Siguiente ›', 'Añade la capa siguiente'], ['‹', 'Vuelve a la capa anterior'],
    ['Pila de arriba', 'Toca una capa para ir directamente'], ['Un bloque o «Cabecera»', 'Muestra todos los campos'],
    ['❚❚', 'Pausa el giro del paquete'], ['↺', 'Empieza el recorrido de nuevo'], ['✕', 'Sale al inicio']
  ].map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  $('ficha').hidden = false;
  $('resumen').hidden = true;
}
$('btn-ayuda').addEventListener('click', abrirAyuda);
// Salir al inicio desde la vista de RA (heurística 3)
$('btn-salir-ar').addEventListener('click', () => { pararAR(); cerrarFicha(); mostrarPantalla('inicio'); });

function cerrarFicha() { $('ficha').hidden = true; $('resumen').hidden = false; }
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
