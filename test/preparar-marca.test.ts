/**
 * Punto 2 · Al dar de alta un local: sus tokens y sus fuentes (Google Fonts, OFL, con la Ñ y las tildes comprobadas).
 * Sin red: el proveedor de fuentes es falso y devuelve una fuente OFL del propio catálogo con otro nombre.
 */
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { archivoPrincipal, carpetaDeGoogle } from '../src/adaptadores/fuentes/GoogleFontsGithub.js';
import { familiaDe, parecidaDelCatalogo, prepararMarca, tokenDeColor } from '../src/aplicacion/prepararMarca.js';
import { RAIZ } from '../src/config.js';
import { Tokens } from '../src/dominio/diseno/intencion.js';
import { Marca } from '../src/dominio/modelos.js';
import type { ProveedorDeFuentes } from '../src/puertos/ProveedorDeFuentes.js';

let raiz: string;
const t_limpiar: string[] = [];
before(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'estudio-marca-'));
  await mkdir(join(raiz, 'recursos', 'tipografias'), { recursive: true });
  await copyFile(join(RAIZ, 'recursos', 'tipografias', 'catalogo.json'), join(raiz, 'recursos', 'tipografias', 'catalogo.json'));
});
after(async () => { await rm(raiz, { recursive: true, force: true }); for (const c of t_limpiar) await rm(c, { recursive: true, force: true }); });

const marca = (slug: string, tipografias: Array<{ rol: 'TITULOS' | 'TEXTOS' | 'ROTULO'; descripcion: string }>) =>
  Marca.parse({ slug, nombre: 'Prueba', ciudad: 'Málaga', descripcion: 'x', tonos: ['Elegante'], colores: [{ nombre: 'Oro', hex: '#CFA670' }, { nombre: 'Negro', hex: '#222222' }, { nombre: 'Gris profesional', hex: '#D4D4D4' }], tipografias });

describe('Punto 2 · tokens y fuentes al dar de alta un local', () => {
  it('nombres: la familia sin palabras de clasificación, la carpeta de Google y un token por color', () => {
    assert.equal(familiaDe('Bebas Neue Sans-Serif'), 'Bebas Neue');
    assert.equal(familiaDe('Lora Serif'), 'Lora');
    assert.equal(carpetaDeGoogle('Abril Fatface'), 'abrilfatface');
    assert.equal(tokenDeColor('Gris profesional'), 'gris-profesional');
    assert.equal(parecidaDelCatalogo('script de pincel', 'TITULOS'), 'kaushan-script');
    const meta = 'name: "X"\nlicense: "OFL"\ncategory: "SANS_SERIF"\nfonts {\n  style: "normal"\n  weight: 400\n  filename: "X-Regular.ttf"\n}\nfonts {\n  style: "normal"\n  weight: 400\n  filename: "X[wght].ttf"\n}';
    assert.deepEqual(archivoPrincipal(meta), { archivo: 'X[wght].ttf', categoria: 'SANS_SERIF', licencia: 'OFL' });
  });

  it('una fuente que no está: se descarga, se comprueba la Ñ y entra en el catálogo; las que están, se usan; la que no existe, se sustituye y queda pendiente', async () => {
    const bytes = await readFile(join(RAIZ, 'recursos', 'tipografias', 'caveat', 'Caveat[wght].ttf'));
    const proveedor: ProveedorDeFuentes = {
      nombre: 'falso',
      buscar: async (familia) => (familia === 'Fuente Nueva' ? { familia, archivo: { nombre: 'FuenteNueva[wght].ttf', bytes }, licencia: Buffer.from('OFL'), url: 'https://ejemplo/ofl/fuentenueva', categoria: 'HANDWRITING' } : undefined),
    };
    const r = await prepararMarca({ raiz, proveedor, hoy: () => '2026-11-15' }, marca('prueba', [
      { rol: 'TITULOS', descripcion: 'Fuente Nueva Display' },
      { rol: 'TEXTOS', descripcion: 'Lato' },
      { rol: 'ROTULO', descripcion: 'Una Que No Existe Sans-Serif' },
    ]));
    assert.deepEqual(r.fuentes.map((f) => [f.rol, f.estado, f.id]), [
      ['TITULOS', 'DESCARGADA', 'fuente-nueva'],
      ['TEXTOS', 'EN_CATALOGO', 'lato'],
      ['ROTULO', 'SUSTITUIDA', 'archivo'],
    ]);
    assert.match(r.fuentes[2]!.nota, /PENDIENTE de confirmar/);
    await stat(join(raiz, 'recursos', 'tipografias', 'fuente-nueva', 'OFL.txt'));
    const catalogo = JSON.parse(await readFile(join(raiz, 'recursos', 'tipografias', 'catalogo.json'), 'utf8'));
    assert.ok(catalogo.fuentes.some((f: { id: string; licencia: string }) => f.id === 'fuente-nueva' && f.licencia === 'OFL-1.1'));
    const tokens = Tokens.parse(JSON.parse(await readFile(r.tokens, 'utf8')));
    assert.deepEqual(Object.keys(tokens.colores), ['oro', 'negro', 'gris-profesional']);
    assert.equal(tokens.estilos.titular?.fuente, 'fuente-nueva');
    // Una segunda vez no sobrescribe.
    assert.equal((await prepararMarca({ raiz, proveedor, hoy: () => '2026-11-15' }, marca('prueba', []))).creados, false);
  });

  /** Un alta con una sola fuente descargada: `bytes` es lo que «descarga» el proveedor falso. */
  const darDeAlta = async (slug: string, nombre: string, bytes: Buffer) => {
    const base = await mkdtemp(join(tmpdir(), 'estudio-marca-pesos-'));
    await mkdir(join(base, 'recursos', 'tipografias'), { recursive: true });
    await copyFile(join(RAIZ, 'recursos', 'tipografias', 'catalogo.json'), join(base, 'recursos', 'tipografias', 'catalogo.json'));
    const proveedor: ProveedorDeFuentes = {
      nombre: 'falso',
      buscar: async (familia) => (familia === 'Fuente Nueva' ? { familia, archivo: { nombre, bytes }, licencia: Buffer.from('OFL'), url: 'https://ejemplo/ofl/fuentenueva', categoria: 'SANS_SERIF' } : undefined),
    };
    const alta = () => prepararMarca({ raiz: base, proveedor, hoy: () => '2026-12-09' }, marca(slug, [{ rol: 'TITULOS', descripcion: 'Fuente Nueva' }, { rol: 'TEXTOS', descripcion: 'Lato' }]));
    const catalogo = async () => JSON.parse(await readFile(join(base, 'recursos', 'tipografias', 'catalogo.json'), 'utf8')) as { fuentes: Array<{ id: string; ejes?: Record<string, number[]>; pesos?: number[] }> };
    return { base, alta, catalogo };
  };

  it('SOCI-63: una fuente estática declara su peso (OS/2); una variable, los rangos de sus ejes; el selector web las ofrece', async () => {
    const { familiasDelCatalogo } = await import('../src/aplicacion/reel/familiasTipograficas.js');
    const estatica = await darDeAlta('estatica', 'FuenteNueva-Bold.ttf', await readFile(join(RAIZ, 'recursos', 'tipografias', 'lato', 'Lato-Bold.ttf')));
    t_limpiar.push(estatica.base);
    await estatica.alta();
    const e = (await estatica.catalogo()).fuentes.find(f => f.id === 'fuente-nueva')!;
    assert.deepEqual([e.pesos, e.ejes], [[700], undefined]);
    assert.deepEqual((await familiasDelCatalogo(join(estatica.base, 'recursos', 'tipografias'))).find(f => f.archivo === 'fuente-nueva/FuenteNueva-Bold.ttf')!.pesos, [700]);

    const variable = await darDeAlta('variable', 'FuenteNueva[wght].ttf', await readFile(join(RAIZ, 'recursos', 'tipografias', 'caveat', 'Caveat[wght].ttf')));
    t_limpiar.push(variable.base);
    await variable.alta();
    const v = (await variable.catalogo()).fuentes.find(f => f.id === 'fuente-nueva')!;
    assert.deepEqual([v.pesos, v.ejes], [undefined, { wght: [400, 700] }]);
    assert.deepEqual((await familiasDelCatalogo(join(variable.base, 'recursos', 'tipografias'))).find(f => f.archivo === 'fuente-nueva/FuenteNueva[wght].ttf')!.pesos, [400, 500, 600, 700]);
  });

  it('SOCI-63: un archivo que no se puede leer falla en cerrado, en español, sin dejar carpeta ni entrada', async () => {
    const roto = await darDeAlta('rota', 'FuenteNueva.ttf', Buffer.from('esto no es una tipografía'));
    t_limpiar.push(roto.base);
    await assert.rejects(roto.alta(), /No se puede leer la fuente FuenteNueva\.ttf/);
    assert.equal((await roto.catalogo()).fuentes.some(f => f.id === 'fuente-nueva'), false);
    await assert.rejects(stat(join(roto.base, 'recursos', 'tipografias', 'fuente-nueva')));
    await assert.rejects(stat(join(roto.base, 'marcas', 'rota', 'tokens.json')), 'no hay marca a medias');
  });

  it('SOCI-63: pesosDeLaFuente lee ejes y OS/2 de las fuentes del repo; Playfair Display declara su eje wght en el catálogo', async () => {
    const { pesosDeLaFuente } = await import('../src/aplicacion/prepararMarca.js');
    const f = (ruta: string) => pesosDeLaFuente(join(RAIZ, 'recursos', 'tipografias', ruta));
    assert.deepEqual(f('lato/Lato-Regular.ttf'), { pesos: [400] });
    assert.deepEqual(f('mattone/Mattone-Black.ttf'), { pesos: [900] });
    assert.deepEqual(f('anybody/Anybody[wdth,wght].ttf'), { ejes: { wdth: [50, 150], wght: [100, 900] } });
    assert.deepEqual(f('league-gothic/LeagueGothic[wdth].ttf'), { ejes: { wdth: [75, 100] }, pesos: [400] });
    assert.throws(() => f('catalogo.json'), /no es una tipografía válida/);
    const catalogo = JSON.parse(await readFile(join(RAIZ, 'recursos', 'tipografias', 'catalogo.json'), 'utf8')) as { fuentes: Array<{ familia: string; ejes?: unknown; pesos?: unknown }> };
    const playfair = catalogo.fuentes.find(x => x.familia === 'Playfair Display')!;
    assert.deepEqual([playfair.ejes, playfair.pesos], [{ wght: [400, 900] }, undefined]);
    assert.deepEqual(f('playfair-display/PlayfairDisplay[wght].ttf'), { ejes: { wght: [400, 900] } }, 'coincide con el archivo');
    const { familiasDelCatalogo } = await import('../src/aplicacion/reel/familiasTipograficas.js');
    assert.deepEqual((await familiasDelCatalogo(join(RAIZ, 'recursos', 'tipografias'))).find(x => x.familia === 'Playfair Display')!.pesos, [400, 500, 600, 700, 800, 900], 'el selector no cambia');
  });

  it('SOCI-63: si TITULOS se descarga y TEXTOS falla, se borran las carpetas de esta alta; las que ya existían, no; el catálogo no cambia y no hay tokens', async () => {
    const lato = await readFile(join(RAIZ, 'recursos', 'tipografias', 'lato', 'Lato-Regular.ttf'));
    const base = await mkdtemp(join(tmpdir(), 'estudio-marca-huerfanas-'));
    t_limpiar.push(base);
    const tipografias = join(base, 'recursos', 'tipografias');
    await mkdir(tipografias, { recursive: true });
    await copyFile(join(RAIZ, 'recursos', 'tipografias', 'catalogo.json'), join(tipografias, 'catalogo.json'));
    // Una carpeta de fuente que ya existía antes del alta (sin entrada en el catálogo): no se toca.
    await mkdir(join(tipografias, 'dos-roto'), { recursive: true });
    await writeFile(join(tipografias, 'dos-roto', 'previa.txt'), 'previa');
    const antes = await readFile(join(tipografias, 'catalogo.json'), 'utf8');
    const datos: Record<string, [string, Buffer]> = { 'Uno Nuevo': ['UnoNuevo-Regular.ttf', lato], 'Dos Roto': ['DosRoto.ttf', Buffer.from('basura')], 'Tres Nuevo': ['TresNuevo.ttf', lato] };
    const proveedor: ProveedorDeFuentes = {
      nombre: 'falso',
      buscar: async (f) => (datos[f] ? { familia: f, archivo: { nombre: datos[f][0], bytes: datos[f][1] }, licencia: Buffer.from('OFL'), url: 'https://ejemplo/ofl/x', categoria: 'SANS_SERIF' } : undefined),
    };
    const estado = async () => ({ carpetas: (await readdir(tipografias)).sort(), catalogo: await readFile(join(tipografias, 'catalogo.json'), 'utf8'), tokens: await stat(join(base, 'marcas', 'huerfanas', 'tokens.json')).then(() => true, () => false) });
    const conRoles = (...r: Array<['TITULOS' | 'TEXTOS' | 'ROTULO', string]>) => marca('huerfanas', r.map(([rol, descripcion]) => ({ rol, descripcion })));
    const previo = await estado();
    // TEXTOS ilegible tras un TITULOS bueno.
    await assert.rejects(prepararMarca({ raiz: base, proveedor, hoy: () => '2026-12-09' }, conRoles(['TITULOS', 'Uno Nuevo'], ['TEXTOS', 'Dos Roto'])), /No se puede leer la fuente DosRoto\.ttf/);
    assert.deepEqual(await estado(), { ...previo, carpetas: previo.carpetas });
    assert.equal(await readFile(join(tipografias, 'dos-roto', 'previa.txt'), 'utf8'), 'previa', 'la carpeta que ya existía sigue intacta');
    assert.equal((await estado()).catalogo, antes, 'el catálogo no cambia byte a byte');
    // ROTULO ilegible tras TITULOS y TEXTOS buenos: se borran las dos carpetas nuevas.
    await assert.rejects(prepararMarca({ raiz: base, proveedor, hoy: () => '2026-12-09' }, conRoles(['TITULOS', 'Uno Nuevo'], ['TEXTOS', 'Tres Nuevo'], ['ROTULO', 'Dos Roto'])), /No se puede leer la fuente/);
    assert.deepEqual(await estado(), previo);
  });
});
