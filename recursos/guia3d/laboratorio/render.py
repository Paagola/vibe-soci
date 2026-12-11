"""Render local de una guía vertical a partir de una escena GLB y una secuencia aprobable."""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

carpeta = Path(sys.argv[sys.argv.index("--") + 1])
plan = json.loads((carpeta / "secuencia.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(carpeta / "escena.glb"))
escena = bpy.context.scene
escena.render.engine = "BLENDER_WORKBENCH"
escena.render.resolution_x = 270
escena.render.resolution_y = 480
escena.render.resolution_percentage = 100
escena.render.fps = 8
escena.frame_start = 1
escena.frame_end = plan["duracionS"] * escena.render.fps
vista = escena.display.shading
vista.light = "STUDIO"
vista.color_type = "MATERIAL"
vista.background_type = "WORLD"
escena.world = bpy.data.worlds.new("Fondo")
escena.world.color = (0.055, 0.075, 0.095)
for material in bpy.data.materials:
    if material.node_tree:
        shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
        if shader:
            material.diffuse_color = shader.inputs["Base Color"].default_value

bpy.ops.object.camera_add()
camara = bpy.context.object
camara.data.lens = 40
escena.camera = camara
motivo = bpy.data.objects[plan["motivo"]]
posicion_inicial = motivo.location.copy()
for paso in plan["pasos"]:
    frame = 1 + round((escena.frame_end - 1) * paso["fraccion"])
    camara.location = paso["camara"]
    camara.rotation_euler = (Vector(paso["mira"]) - camara.location).to_track_quat("-Z", "Y").to_euler()
    camara.keyframe_insert(data_path="location", frame=frame)
    camara.keyframe_insert(data_path="rotation_euler", frame=frame)
    motivo.location = posicion_inicial + Vector(paso["desplazamiento"])
    motivo.keyframe_insert(data_path="location", frame=frame)

escena.render.image_settings.file_format = "PNG"
for indice, paso in enumerate(plan["pasos"], start=1):
    escena.frame_set(1 + round((escena.frame_end - 1) * paso["fraccion"]))
    escena.render.filepath = str(carpeta / f"guia-{indice}.png")
    bpy.ops.render.render(write_still=True)

escena.frame_set(1)
escena.render.filepath = "//animacion/"
bpy.ops.wm.save_as_mainfile(filepath=str(carpeta / "escena.blend"))
