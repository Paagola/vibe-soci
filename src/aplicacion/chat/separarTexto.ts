import type { Intencion } from '../../dominio/diseno/intencion.js';
import { dentroDe, rectDeCaja, type Rect } from '../../dominio/diseno/reticula.js';
import type { CapaResuelta, Problema, Resuelto } from '../../dominio/diseno/resuelto.js';

type Texto = Extract<CapaResuelta, { tipo: 'texto' }>;
type Separacion = NonNullable<Problema['separacion']>;
type Choque = Problema & { capa: string; separacion: Separacion };

export function esChoque(dato: Separacion | undefined): boolean {
  return dato !== undefined && ('fraccionDeTinta' in dato || dato.huecoPx < 0);
}

function yaChocaban(previo: Separacion, nuevo: Separacion): boolean {
  return 'huecoPx' in previo
    ? 'huecoPx' in nuevo && previo.huecoPx < 0 && previo.huecoPx <= nuevo.huecoPx + 0.5
    : 'fraccionDeTinta' in nuevo && previo.fraccionDeTinta + .002 >= nuevo.fraccionDeTinta;
}

export function choquesNuevos(actual: Resuelto, anterior: Resuelto): Choque[] {
  return actual.problemas.filter((p): p is Choque => {
    const separacion = p.separacion;
    if (!p.capa || !separacion || !esChoque(separacion)) return false;
    const { con } = separacion;
    return !anterior.problemas.some((previo) => previo.separacion &&
      ((previo.capa === p.capa && previo.separacion.con === con) || (previo.capa === con && previo.separacion.con === p.capa)) &&
      yaChocaban(previo.separacion, separacion));
  });
}

function esTextoVisible(capa: CapaResuelta): capa is Texto {
  return capa.tipo === 'texto' && !capa.decorativo && capa.opacidad > 0;
}

function cambioDeCaja(texto: Texto, anterior: Resuelto): boolean {
  const previa = anterior.capas.find((capa) => capa.id === texto.id);
  return previa?.tipo !== 'texto' || JSON.stringify(previa.caja) !== JSON.stringify(texto.caja);
}

function opciones(tinta: Rect, obstaculo: Rect, aire: number): Rect[] {
  return [
    { ...tinta, y: obstaculo.y - tinta.h - aire },
    { ...tinta, y: obstaculo.y + obstaculo.h + aire },
    { ...tinta, x: obstaculo.x - tinta.w - aire },
    { ...tinta, x: obstaculo.x + obstaculo.w + aire },
  ];
}

function hayAire(a: Rect, b: Rect, aire: number): boolean {
  return a.x + a.w <= b.x || b.x + b.w <= a.x ||
    a.y + a.h + aire <= b.y || b.y + b.h + aire <= a.y;
}

/** Busca el movimiento más corto de una sola capa editada y mantiene la medida de su caja. */
export function separarTexto(intencion: Intencion, actual: Resuelto, anterior: Resuelto, choques: Choque[]): boolean {
  const minimos = choques.flatMap(({ separacion }) => 'minimoPx' in separacion ? [separacion.minimoPx] : []);
  if (minimos.length !== choques.length) return false;
  const textos = actual.capas.filter(esTextoVisible);
  const ids = new Set(choques.flatMap((p) => [p.capa, p.separacion.con]));
  const editados = textos.filter((t) => ids.has(t.id) && cambioDeCaja(t, anterior));
  const [texto] = editados;
  if (editados.length !== 1 || !texto || texto.giro || texto.rotacion || texto.recorte || texto.contorno) return false;
  const capa = intencion.capas.find((c) => c.id === texto.id);
  if (capa?.tipo !== 'texto' || intencion.relaciones.some((r) => r.tipo === 'detras' && r.texto === capa.id)) return false;
  const { ancho, alto } = actual.lienzo;
  const zona = texto.sangrado ? { x: 0, y: 0, w: ancho, h: alto } : actual.zonaSegura;
  const obstaculos = textos.filter((c) => c.id !== texto.id);
  const aire = Math.max(...minimos) + 1;
  const distancia = (r: Rect) => Math.abs(r.x - texto.caja.x) + Math.abs(r.y - texto.caja.y);
  const destino = obstaculos.filter((c) => ids.has(c.id))
    .flatMap((c) => opciones(texto.caja, c.caja, aire))
    .sort((a, b) => distancia(a) - distancia(b))
    .find((r) => dentroDe(r, zona) && obstaculos.every((c) => hayAire(r, c.caja, aire)));
  if (!destino) return false;
  const caja = rectDeCaja(capa.caja, actual.lienzo, intencion.reticula);
  capa.caja = {
    x: (caja.x + destino.x - texto.caja.x) / ancho,
    y: (caja.y + destino.y - texto.caja.y) / alto,
    w: caja.w / ancho, h: caja.h / alto,
  };
  return true;
}
