"""Validación y cinemática directa de zonas y esqueleto articulado en CPU."""

import copy
import math

MATERIALES = {
    "porcelana": ((0.79, 0.79, 0.74), 0.36, 0.03),
    "marfil": ((0.67, 0.66, 0.59), 0.48, 0.02),
    "exterior": ((0.57, 0.56, 0.50), 0.45, 0.04),
    "metal": ((0.54, 0.55, 0.53), 0.32, 0.55),
    "grafito": ((0.28, 0.30, 0.29), 0.52, 0.08),
    "vidrio": ((0.43, 0.49, 0.49), 0.25, 0.18),
    "crema": ((0.78, 0.74, 0.62), 0.58, 0.0),
    "pistacho": ((0.57, 0.60, 0.44), 0.66, 0.0),
    "bizcocho": ((0.65, 0.54, 0.40), 0.63, 0.0),
    "acento": ((0.64, 0.24, 0.12), 0.50, 0.14),
}


def numero(valor):
    return type(valor) in (float, int) and math.isfinite(valor)


def vector(valor, longitud, positivo=False):
    return (
        isinstance(valor, list)
        and len(valor) == longitud
        and all(numero(x) and (not positivo or x > 0) for x in valor)
    )


def validar_piezas(piezas, componentes, materiales=MATERIALES, cadena=()):
    if not isinstance(piezas, dict):
        raise ValueError("Se espera un objeto de piezas identificadas por nombre.")
    for nombre, pieza in piezas.items():
        if not isinstance(pieza, dict) or not isinstance(pieza.get("tipo"), str):
            raise ValueError(f"Pieza inválida: {nombre}.")
        tipo = pieza["tipo"]
        centro = pieza.get("centro", [0, 0, 0])
        acabado = pieza.get("material", "marfil")
        rot = pieza.get("rotacion", [0, 0, 0])
        if (
            not vector(centro, 3)
            or not isinstance(acabado, str)
            or acabado not in materiales
            or not vector(rot, 3)
        ):
            raise ValueError(f"Centro, material o rotación inválido en {nombre}.")
        if tipo == "instancia":
            plantilla = pieza.get("componente")
            if not isinstance(plantilla, str) or plantilla not in componentes or plantilla in cadena:
                raise ValueError(f"Componente inexistente o circular en {nombre}: {plantilla}.")
            valido = vector(pieza.get("escala", [1, 1, 1]), 3, positivo=True)
            validar_piezas(componentes[plantilla], componentes, materiales, (*cadena, plantilla))
        elif tipo in {"caja", "elipsoide"}:
            valido = vector(pieza.get("medidas"), 3, positivo=True)
        elif tipo == "tubo":
            inicio, fin, radio = (pieza.get(c) for c in ("inicio", "fin", "radio"))
            valido = vector(inicio, 3) and vector(fin, 3) and inicio != fin and numero(radio) and radio > 0
        elif tipo == "torno":
            perfil = pieza.get("perfil")
            valido = (
                isinstance(perfil, list)
                and len(perfil) >= 2
                and all(vector(p, 2) and p[0] > 0 for p in perfil)
                and all(a != b for a, b in zip(perfil, perfil[1:]))
            )
        elif tipo == "prisma":
            planta, altura = pieza.get("planta"), pieza.get("altura")
            valido = (
                isinstance(planta, list)
                and len(planta) >= 3
                and all(vector(p, 2) for p in planta)
                and len({tuple(p) for p in planta}) >= 3
                and numero(altura)
                and altura > 0
            )
        elif tipo == "malla":
            vertices, caras = pieza.get("vertices"), pieza.get("caras")
            valido = (
                isinstance(vertices, list)
                and len(vertices) >= 3
                and all(vector(v, 3) for v in vertices)
                and isinstance(caras, list)
                and bool(caras)
                and all(
                    isinstance(cara, list)
                    and len(cara) >= 3
                    and all(type(i) is int and 0 <= i < len(vertices) for i in cara)
                    and len(set(cara)) == len(cara)
                    for cara in caras
                )
            )
        else:
            raise ValueError(f"Tipo de geometría desconocido en {nombre}: {tipo}.")
        if not valido:
            raise ValueError(f"Dimensiones, vértices o parámetros inválidos en {nombre}.")


def validar_zonas(zonas, materiales=MATERIALES):
    if not isinstance(zonas, dict) or not zonas:
        raise ValueError("Se espera un mapa con al menos una zona.")
    for nombre, zona in zonas.items():
        if not isinstance(zona, dict) or not isinstance(zona.get("objetivos"), dict) or not zona["objetivos"]:
            raise ValueError(f"Objetivos inválidos en zona {nombre}.")
        for obj, pos in zona["objetivos"].items():
            if not vector(pos, 3):
                raise ValueError(f"Objetivo inválido {nombre}.{obj}.")
        componentes = zona.get("componentes", {})
        validar_piezas(zona.get("base", {}), componentes, materiales)
        estados = zona.get("estados")
        if not isinstance(estados, dict) or not estados:
            raise ValueError(f"Faltan estados en zona {nombre}.")
        for estado, cambios in estados.items():
            if not isinstance(cambios, dict):
                raise ValueError(f"Estado inválido {nombre}.{estado}.")
            activos = {k: v for k, v in cambios.items() if v is not None}
            validar_piezas(activos, componentes, materiales)


def mezclar_pose(pose_a, pose_b, t):
    """Interpola linealmente articulaciones [rx, ry, rz] y posición raíz."""
    resultado = copy.deepcopy(pose_a)
    for clave, val_b in pose_b.items():
        val_a = resultado.get(clave)
        if (
            isinstance(val_b, list)
            and isinstance(val_a, list)
            and len(val_a) == len(val_b)
            and all(numero(x) for x in val_a)
            and all(numero(x) for x in val_b)
        ):
            resultado[clave] = [a + (b - a) * t for a, b in zip(val_a, val_b)]
        elif isinstance(val_b, dict) and isinstance(val_a, dict):
            resultado[clave] = mezclar_pose(val_a, val_b, t)
        else:
            resultado[clave] = copy.deepcopy(val_a if t < 0.5 else val_b)
    return resultado


def expandir_esqueleto(esqueleto_def, pose):
    """Convierte un esqueleto jerárquico + pose en una jerarquía de componentes plana."""
    ubicacion = pose.get("ubicacion", [0, 0, 0])
    orientacion = pose.get("orientacion", [0, 0, 0])
    articulaciones = pose.get("articulaciones", {})
    visibles = set(pose.get("accesorios", []))
    componentes = {}

    def construir_nodo(nombre_nodo, nodo):
        comp_id = f"__esq_{nombre_nodo}"
        piezas = {}
        for idx, geo in enumerate(nodo.get("geometria", [])):
            req_acc = geo.get("solo_accesorio")
            if req_acc and req_acc not in visibles:
                continue
            g = {k: v for k, v in geo.items() if k != "solo_accesorio"}
            piezas[f"g_{idx}"] = g
        for nombre_hijo, hijo in nodo.get("hijos", {}).items():
            hijo_comp = construir_nodo(nombre_hijo, hijo)
            rot = articulaciones.get(nombre_hijo, hijo.get("rotacion", [0, 0, 0]))
            piezas[f"j_{nombre_hijo}"] = {
                "tipo": "instancia",
                "componente": hijo_comp,
                "centro": hijo.get("pivote", [0, 0, 0]),
                "rotacion": rot,
            }
        componentes[comp_id] = piezas
        return comp_id

    raiz_comp = construir_nodo("raiz", esqueleto_def["raiz"])
    instancia_raiz = {
        "tipo": "instancia",
        "componente": raiz_comp,
        "centro": ubicacion,
        "rotacion": orientacion,
    }
    return componentes, instancia_raiz


def resolver(zona, estado, esqueleto_def=None, pose=None):
    piezas = {**zona["base"], **zona["estados"][estado]}
    accesorios = set(pose.get("accesorios", [])) if pose else set()
    activos = {k: v for k, v in piezas.items() if v is not None and v.get("sin_accesorio") not in accesorios}
    componentes = dict(zona.get("componentes", {}))
    if esqueleto_def is not None and pose is not None:
        esq_comps, esq_inst = expandir_esqueleto(esqueleto_def, pose)
        componentes.update(esq_comps)
        activos["__personaje__"] = esq_inst
    return activos, componentes
