"""Regresiones de geometría de Casa Classic, sin render ni proveedores."""
import importlib
import json
from math import dist
from pathlib import Path
import sys
import unittest

raiz = Path(sys.argv.pop(1)).resolve() if len(sys.argv) > 1 else Path(__file__).parent
sys.path.insert(0, str(raiz / "motor"))
motor = importlib.import_module("proyectar-cpu")
zona = json.loads((raiz / "locales/casa-classic.json").read_text())["casa-classic"]
verter, servido = json.loads((raiz / "tomas/reel-coctel.json").read_text())[-2:]
poses = json.loads((raiz / "poses/coctel-clasico.json").read_text())
esqueleto = json.loads((raiz / "esqueleto/coctelero.json").read_text())


class ContinuidadCasaClassic(unittest.TestCase):
    def resolver(self, toma, t):
        pose, camara, estado = motor.muestrear_keyframes(zona, toma, poses, t)
        piezas, _ = motor.resolver(zona, estado, esqueleto, pose)
        return piezas, pose.get("accesorios", []), camara

    def test_coctelera_unica(self):
        for t in (0, 0.1, 0.28, 0.6, 1):
            piezas, mano, _ = self.resolver(servido, t)
            self.assertEqual(int("coctelera_barra" in piezas) + int("coctelera_der" in mano), 1, t)

    def test_lima_unica_y_en_plato_hasta_recogida(self):
        for t, esperado in ((0, "plato"), (0.279, "plato"), (0.28, "mano"), (0.579, "mano"), (0.58, "copa"), (0.74, "copa"), (1, "copa")):
            piezas, mano, _ = self.resolver(servido, t)
            ubicaciones = [k for k, hay in (("plato", "lima_platillo" in piezas),
                                          ("mano", "lima_izq" in mano),
                                          ("copa", "lima" in piezas)) if hay]
            self.assertEqual(ubicaciones, [esperado], t)

    def test_transferencias_sin_salto_de_posicion(self):
        def posicion_de_accesorio(pose, mano, etiqueta):
            nodo = esqueleto["raiz"]
            cadena = [(pose["ubicacion"], pose["orientacion"])]
            for nombre in ("torso", f"hombro_{mano}", f"codo_{mano}", f"mano_{mano}"):
                nodo = nodo["hijos"][nombre]
                cadena.append((nodo["pivote"], pose["articulaciones"][nombre]))
            centro = next(g["centro"] for g in nodo["geometria"] if g.get("solo_accesorio") == etiqueta)
            for desplazamiento, rotacion in reversed(cadena):
                centro = motor.transformar(centro, desplazamiento, rotacion)
            return centro

        recogida = poses["decorar_recoger"]
        colocacion = poses["decorar_colocar"]
        for pose, mano, etiqueta, centro in (
            (recogida, "izq", "lima_izq", (0.32, -0.10, 1.11)),
            (recogida, "der", "coctelera_der", (0.02, -0.05, 1.092)),
            (colocacion, "izq", "lima_izq", (0.21, -0.12, 1.195)),
        ):
            self.assertLess(dist(posicion_de_accesorio(pose, mano, etiqueta), centro), 0.02, etiqueta)

    def test_nivel_visible_y_continuo_en_el_corte(self):
        niveles = []
        for t in [i / 44 for i in range(45)]:
            pose, _, _ = motor.muestrear_keyframes(zona, verter, poses, t)
            liquido = motor.generar_fluido(esqueleto, pose, verter["fluido"], t).get("__fluido_liquido")
            niveles.append(liquido["perfil"][-1][1] if liquido else 0)
        self.assertEqual((niveles[0], niveles[-1]), (0, 0.075))
        self.assertEqual(niveles, sorted(niveles))
        piezas, _, camara = self.resolver(servido, 0)
        self.assertEqual(piezas["liquido"]["perfil"][-1][1], niveles[-1])
        self.assertEqual(camara, self.resolver(verter, 1)[2])
        self.assertTrue(any("opacidad" in pieza for pieza in motor.exportar(zona, servido)["piezas"]))


if __name__ == "__main__":
    unittest.main()
