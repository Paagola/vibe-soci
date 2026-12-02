import { cn } from '@/lib/utils';

const poses = {
  saludo: { archivo: 'director-asomado.webp', width: 360, height: 353 },
  espera: { archivo: 'director-espera.webp', width: 179, height: 350 },
  conexion: { archivo: 'director-conexion.webp', width: 103, height: 180 },
} as const;

export function MascotaSociety({ pose, className }: { pose: keyof typeof poses; className?: string }) {
  const { archivo, width, height } = poses[pose];
  return <img
    src={`/society/${archivo}`}
    width={width}
    height={height}
    alt=""
    decoding="async"
    draggable={false}
    className={cn('mascota-society', className)}
  />;
}
