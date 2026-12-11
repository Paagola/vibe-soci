"""Proyector CPU sin Blender con esqueleto jerárquico, perspectiva y coreografía multi-keyframe."""

import argparse
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from zonas import MATERIALES, mezclar_pose, resolver, validar_zonas


def suma(a, b):
    return tuple(x + y for x, y in zip(a, b))


def resta(a, b):
    return tuple(x - y for x, y in zip(a, b))


def producto(a, b):
    return sum(x * y for x, y in zip(a, b))


def cruz(a, b):
    x, y, z = a
    u, v, w = b
    return y * w - z * v, z * u - x * w, x * v - y * u


def normal(v):
    longitud = math.sqrt(producto(v, v))
    return tuple(x / longitud for x in v) if longitud > 1e-10 else (0, 0, 0)


def transformar(punto, centro, rotacion, escala=(1, 1, 1)):
    x, y, z = (p * e for p, e in zip(punto, escala))
    a, b, c = map(math.radians, rotacion)
    y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
    x, z = x * math.cos(b) + z * math.sin(b), -x * math.sin(b) + z * math.cos(b)
    x, y = x * math.cos(c) - y * math.sin(c), x * math.sin(c) + y * math.cos(c)
    return suma((x, y, z), centro)


def prisma(planta, inferior, superior):
    n = len(planta)
    vertices = [(x, y, z) for z in (inferior, superior) for x, y in planta]
    caras = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    caras.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
    return vertices, caras


def torno(perfil, lados):
    vertices = [
        (radio * math.cos(i * math.tau / lados), radio * math.sin(i * math.tau / lados), z)
        for radio, z in perfil
        for i in range(lados)
    ]
    caras = [tuple(reversed(range(lados)))]
    for base in range(0, len(vertices) - lados, lados):
        for i in range(lados):
            j = (i + 1) % lados
            caras.append((base + i, base + j, base + j + lados, base + i + lados))
    caras.append(tuple(range(len(vertices) - lados, len(vertices))))
    return vertices, caras


def geometria(pieza):
    tipo = pieza["tipo"]
    if tipo == "malla":
        return pieza["vertices"], pieza["caras"]
    if tipo == "caja":
        x, y, z = (d / 2 for d in pieza["medidas"])
        return prisma([(-x, -y), (x, -y), (x, y), (-x, y)], -z, z)
    if tipo == "prisma":
        return prisma(pieza["planta"], 0, pieza["altura"])
    if tipo == "torno":
        return torno(pieza["perfil"], 36)
    if tipo == "elipsoide":
        perfil = [
            (max(0.001, math.sin(i * math.pi / 10)), -math.cos(i * math.pi / 10))
            for i in range(11)
        ]
        vertices, caras = torno(perfil, 18)
        return [tuple(x * d for x, d in zip(v, pieza["medidas"])) for v in vertices], caras
    inicio, fin = pieza["inicio"], pieza["fin"]
    eje = resta(fin, inicio)
    longitud = math.sqrt(producto(eje, eje))
    arriba = normal(eje)
    referencia = (0, 1, 0) if abs(arriba[2]) > 0.9 else (0, 0, 1)
    derecha = normal(cruz(referencia, arriba))
    frente = cruz(arriba, derecha)
    vertices, caras = torno([(pieza["radio"], 0), (pieza["radio"], longitud)], 14)
    vertices = [
        suma(inicio, tuple(x * d + y * f + z * a for d, f, a in zip(derecha, frente, arriba)))
        for x, y, z in vertices
    ]
    return vertices, caras


def mallas(piezas, plantillas, padres=()):
    for pieza in piezas.values():
        centro = pieza.get("centro", (0, 0, 0))
        rotacion = pieza.get("rotacion", (0, 0, 0))
        escala = pieza.get("escala", (1, 1, 1))
        transformaciones = ((centro, rotacion, escala), *padres)
        if pieza["tipo"] == "instancia":
            yield from mallas(plantillas[pieza["componente"]], plantillas, transformaciones)
            continue
        vertices, caras = geometria(pieza)
        for transformacion in transformaciones:
            vertices = [transformar(v, *transformacion) for v in vertices]
        color = MATERIALES[pieza.get("material", "marfil")][0]
        yield vertices, caras, color, pieza.get("opacidad")


def resolver_objetivo(zona, objetivo):
    if isinstance(objetivo, list):
        return objetivo
    return zona["objetivos"][objetivo]


def calcular_boquilla(esqueleto_def, pose):
    """Calcula la posición 3D mundial de la boquilla de la coctelera en mano_der."""
    if not esqueleto_def or not pose:
        return (0.12, -0.06, 1.33), (0.04, -0.08, -0.15)
    ubicacion = pose.get("ubicacion", [0, 0, 0])
    orientacion = pose.get("orientacion", [0, 0, 0])
    art = pose.get("articulaciones", {})
    nodo = esqueleto_def["raiz"]
    cadena = [(ubicacion, orientacion, (1, 1, 1))]
    for nombre in ("torso", "hombro_der", "codo_der", "mano_der"):
        nodo = nodo["hijos"][nombre]
        cadena.append(
            (nodo.get("pivote", [0, 0, 0]), art.get(nombre, nodo.get("rotacion", [0, 0, 0])), (1, 1, 1))
        )
    p_boquilla = (0.0, -0.04, 0.11)
    p_base = (0.0, -0.04, -0.11)
    for c, r, s in reversed(cadena):
        p_boquilla = transformar(p_boquilla, c, r, s)
        p_base = transformar(p_base, c, r, s)
    return p_boquilla, normal(resta(p_boquilla, p_base))


def generar_fluido(esqueleto_def, pose, fluido_cfg, t_fase):
    """Simula un chorro parabólico por gravedad desde la boquilla, gotas, nivel y hielo flotante."""
    piezas = {}
    p_copa = fluido_cfg.get("copa_centro", [0.18, -0.14, 1.095])
    nivel_max = fluido_cfg.get("nivel_max", 0.075)
    t_ini = fluido_cfg.get("t_inicio", 0.12)
    t_fin = fluido_cfg.get("t_fin", 0.85)

    if t_fase <= t_ini:
        progreso = 0.0
    elif t_fase >= t_fin:
        progreso = 1.0
    else:
        progreso = (t_fase - t_ini) / max(1e-6, t_fin - t_ini)

    nivel = nivel_max * progreso
    if nivel > 0:
        r_sup = 0.036 + 0.006 * progreso
        piezas["__fluido_liquido"] = {
            "tipo": "torno",
            "centro": p_copa,
            "material": "acento",
            "perfil": [[0.036, 0.0], [r_sup, nivel]],
        }

    z_hielo = p_copa[2] + 0.025 + max(0.0, nivel - 0.02) * 0.65
    piezas["__fluido_hielo"] = {
        "tipo": "caja",
        "centro": [p_copa[0], p_copa[1], z_hielo],
        "medidas": [0.038, 0.038, 0.038],
        "rotacion": [6 * math.sin(t_fase * 6), 5 * math.cos(t_fase * 5), 12 * progreso],
        "material": "vidrio",
    }

    if 0.05 <= t_fase <= 0.92:
        p0, dir_b = calcular_boquilla(esqueleto_def, pose)
        destino = (p_copa[0], p_copa[1], p_copa[2] + nivel)
        dz = max(0.05, p0[2] - destino[2])
        g = 9.81
        vz = max(-0.2, dir_b[2] * 0.25)
        t_caida = (vz + math.sqrt(vz * vz + 2.0 * dz * g)) / g
        vx = (destino[0] - p0[0]) / t_caida
        vy = (destino[1] - p0[1]) / t_caida

        s_ini = 0.0 if t_fase < 0.78 else min(1.0, (t_fase - 0.78) / 0.14)
        s_fin = min(1.0, (t_fase - 0.05) / 0.12) if t_fase < 0.17 else 1.0
        if s_fin > s_ini + 0.05:
            pasos = 6
            pts = []
            for k in range(pasos + 1):
                u = s_ini + (s_fin - s_ini) * (k / pasos)
                tau = u * t_caida
                pts.append((
                    p0[0] + vx * tau,
                    p0[1] + vy * tau,
                    p0[2] + vz * tau - 0.5 * g * tau * tau,
                ))
            for k in range(len(pts) - 1):
                radio = 0.0085 - 0.002 * (k / max(1, len(pts) - 1))
                piezas[f"__chorro_{k}"] = {
                    "tipo": "tubo",
                    "inicio": list(pts[k]),
                    "fin": list(pts[k + 1]),
                    "radio": radio,
                    "material": "acento",
                }
            if s_fin >= 0.95:
                for g_idx, ang in enumerate((0.4, 2.5, 4.6)):
                    fase_g = (t_fase * 9.0 + g_idx * 0.33) % 1.0
                    rx = destino[0] + 0.022 * fase_g * math.cos(ang)
                    ry = destino[1] + 0.022 * fase_g * math.sin(ang)
                    rz = destino[2] + 0.03 * (fase_g - fase_g * fase_g) * 4.0
                    piezas[f"__gota_{g_idx}"] = {
                        "tipo": "elipsoide",
                        "centro": [rx, ry, rz],
                        "medidas": [0.006, 0.006, 0.008],
                        "material": "acento",
                    }
    return piezas


def exportar(zona, toma, esqueleto_def=None, pose=None, camara_override=None, estado_override=None, t_norm=0.5):
    ancho, alto = 396, 704
    camara = camara_override or toma["camara"]
    azimut, elevacion, escala, objetivo = camara
    proyeccion = toma.get("proyeccion", "perspectiva")
    fov = toma.get("fov", 40)

    a, e = map(math.radians, (azimut, elevacion))
    derecha = (math.cos(a), math.sin(a), 0)
    arriba = (-math.sin(a) * math.sin(e), math.cos(a) * math.sin(e), math.cos(e))
    frente = cruz(derecha, arriba)
    luz = normal((-0.44, 0.62, 0.65))
    centro = resolver_objetivo(zona, objetivo)

    tan_half_fov = math.tan(math.radians(fov / 2.0))
    dist_cam = (escala / 2.0) / tan_half_fov
    aumento_orto = alto / escala

    estado = estado_override or toma["estado"]
    piezas = []
    activos, comps = resolver(zona, estado, esqueleto_def=esqueleto_def, pose=pose)
    if "fluido" in toma:
        activos.update(generar_fluido(esqueleto_def, pose, toma["fluido"], t_norm))
    for vertices, caras, color, opacidad in mallas(activos, comps):
        puntos = []
        z_cams = []
        for v in vertices:
            relativo = resta(v, centro)
            x_cam = producto(relativo, derecha)
            y_cam = producto(relativo, arriba)
            z_prof = producto(relativo, frente)
            if proyeccion == "perspectiva":
                z_cam = dist_cam - z_prof
                z_cams.append(z_cam)
                z_safe = max(0.15, z_cam)
                factor = (alto / 2.0) / (z_safe * tan_half_fov)
                px = ancho / 2.0 + x_cam * factor
                py = alto / 2.0 - y_cam * factor
                pz = z_cam
            else:
                z_cams.append(16.0 - z_prof)
                px = ancho / 2.0 + x_cam * aumento_orto
                py = alto / 2.0 - y_cam * aumento_orto
                pz = 16.0 - z_prof
            puntos.append([round(px, 2), round(py, 2), round(pz, 4)])

        triangulos = []
        for cara in caras:
            for i in range(1, len(cara) - 1):
                indices = (cara[0], cara[i], cara[i + 1])
                if proyeccion == "perspectiva" and any(z_cams[j] <= 0.15 for j in indices):
                    continue
                v, w, u = (vertices[j] for j in indices)
                n = normal(cruz(resta(w, v), resta(u, v)))
                luz_cara = round(
                    max(0, producto(luz, tuple(producto(n, eje) for eje in (derecha, arriba, frente)))),
                    3,
                )
                triangulos.append([*indices, luz_cara, luz_cara, luz_cara])
        if triangulos:
            pieza = {"color": color, "puntos": puntos, "triangulos": triangulos}
            if opacidad is not None:
                pieza["opacidad"] = opacidad
            piezas.append(pieza)
    return {"ancho": ancho, "alto": alto, "piezas": piezas}


def smoothstep(t):
    return t * t * (3.0 - 2.0 * t)


def interpolar_camara(zona, cam_a, cam_b, t):
    obj_a = resolver_objetivo(zona, cam_a[3])
    obj_b = resolver_objetivo(zona, cam_b[3])
    obj_t = [oa + (ob - oa) * t for oa, ob in zip(obj_a, obj_b)]
    return [
        cam_a[0] + (cam_b[0] - cam_a[0]) * t,
        cam_a[1] + (cam_b[1] - cam_a[1]) * t,
        cam_a[2] + (cam_b[2] - cam_a[2]) * t,
        obj_t,
    ]


def muestrear_keyframes(zona, toma, poses, t_norm):
    """Devuelve (pose, camara, estado) interpolados en t_norm [0..1] sobre keyframes."""
    kfs = toma.get("keyframes")
    if not kfs:
        pose_ini = poses.get(toma.get("pose_inicio")) if toma.get("pose_inicio") else None
        pose_fin = poses.get(toma.get("pose_fin")) if toma.get("pose_fin") else pose_ini
        s = smoothstep(t_norm)
        pose_t = mezclar_pose(pose_ini, pose_fin, s) if (pose_ini and pose_fin) else pose_ini
        cam_ini = toma["camara"]
        cam_fin = toma.get("camara_fin", cam_ini)
        cam_t = interpolar_camara(zona, cam_ini, cam_fin, s)
        return pose_t, cam_t, toma["estado"]

    if t_norm <= kfs[0]["t"]:
        kf = kfs[0]
        return poses[kf["pose"]], kf.get("camara", toma["camara"]), kf.get("estado", toma["estado"])
    if t_norm >= kfs[-1]["t"]:
        kf = kfs[-1]
        return poses[kf["pose"]], kf.get("camara", toma["camara"]), kf.get("estado", toma["estado"])

    for i in range(len(kfs) - 1):
        k0, k1 = kfs[i], kfs[i + 1]
        if k0["t"] <= t_norm <= k1["t"]:
            span = max(1e-6, k1["t"] - k0["t"])
            local_t = smoothstep((t_norm - k0["t"]) / span)
            pose_t = mezclar_pose(poses[k0["pose"]], poses[k1["pose"]], local_t)
            cam0 = k0.get("camara", toma["camara"])
            cam1 = k1.get("camara", cam0)
            cam_t = interpolar_camara(zona, cam0, cam1, local_t)
            cambio = 0.5
            if toma.get("accesorios_en_keyframe"):
                vigente = k0 if t_norm < k1["t"] else k1
                pose_t["accesorios"] = poses[vigente["pose"]].get("accesorios", [])
                cambio = 1.0
            estado = k0.get("estado", toma["estado"]) if local_t < cambio else k1.get("estado", toma["estado"])
            return pose_t, cam_t, estado

    kf = kfs[-1]
    return poses[kf["pose"]], kf.get("camara", toma["camara"]), kf.get("estado", toma["estado"])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan", type=Path)
    parser.add_argument("salida", type=Path)
    parser.add_argument("--zonas", type=Path, required=True)
    parser.add_argument("--esqueleto", type=Path)
    parser.add_argument("--poses", type=Path)
    parser.add_argument("--toma")
    parser.add_argument("--secuencia", action="store_true", help="Exporta fotogramas interpolados")
    parser.add_argument("--muestras", action="store_true", help="Exporta antes, durante y después por plano")
    parser.add_argument("--fps", type=int, default=15)
    args = parser.parse_args()

    zonas = json.loads(args.zonas.read_text())
    validar_zonas(zonas, MATERIALES)
    tomas = json.loads(args.plan.read_text())
    esqueleto_def = json.loads(args.esqueleto.read_text()) if args.esqueleto else None
    poses = json.loads(args.poses.read_text()) if args.poses else {}

    identificadores = set()
    for toma in tomas:
        id_toma = toma["id"]
        zona = zonas[toma["set"]]
        azimut, elevacion, escala, objetivo = toma["camara"]
        if (
            not re.fullmatch(r"[a-z][a-z0-9-]*", id_toma)
            or id_toma in identificadores
            or toma["estado"] not in zona["estados"]
            or (isinstance(objetivo, str) and objetivo not in zona["objetivos"])
            or not (-180 <= azimut <= 180 and 5 <= elevacion <= 90 and 0.5 <= escala <= 20)
            or type(toma["segundos"]) is not int
            or toma["segundos"] <= 0
        ):
            parser.error(f"Toma inválida: {id_toma}")
        identificadores.add(id_toma)

    if args.toma and args.toma not in identificadores:
        parser.error(f"Toma desconocida: {args.toma}")

    args.salida.mkdir(parents=True, exist_ok=True)
    for toma in tomas:
        if args.toma and toma["id"] != args.toma:
            continue
        zona = zonas[toma["set"]]
        def renderizar(t_norm, destino):
            pose, camara, estado = muestrear_keyframes(zona, toma, poses, t_norm)
            proyeccion = exportar(zona, toma, esqueleto_def, pose, camara, estado, t_norm)
            destino.write_text(json.dumps(proyeccion, separators=(",", ":")))

        if args.muestras:
            for etiqueta, t_norm in (("01-antes", 0), ("02-durante", 0.5), ("03-despues", 1)):
                renderizar(t_norm, args.salida / f'{toma["id"]}_{etiqueta}.json')
        else:
            renderizar(0.5, args.salida / f'{toma["id"]}.json')

        if args.secuencia:
            total_frames = max(2, toma["segundos"] * args.fps)
            sec_dir = args.salida / "secuencia"
            sec_dir.mkdir(parents=True, exist_ok=True)
            for idx in range(total_frames):
                renderizar(idx / (total_frames - 1), sec_dir / f'{toma["id"]}_{idx:04d}.json')
            print(f'Secuencia {toma["id"]}: {total_frames} fotogramas')


if __name__ == "__main__":
    main()
