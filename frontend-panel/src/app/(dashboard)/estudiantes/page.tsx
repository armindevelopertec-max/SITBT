'use client';

import { Migas } from '@/componentes/iu/migas';
import SeccionEstudiantes from './SeccionEstudiantes';

export default function PaginaEstudiantes() {
  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Estudiantes' }]} />

      <div>
        <h1 className="text-2xl font-bold text-foreground">Gestión de Estudiantes</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Administra los estudiantes registrados.
        </p>
      </div>

      <SeccionEstudiantes />
    </div>
  );
}
