import type { Metadata } from 'next';
import './globales.css';
import { ProveedorTema } from '@/tema/proveedor-tema';
import { ProveedorInstitucion } from '@/contextos/ContextoInstitucional';
import DisenoPublico from '@/componentes/diseno/DisenoPublico';

export const metadata: Metadata = {
  title: 'ITBT - Instituto Tecnológico Boliviano de Tecnología',
  description:
    'Formación técnica superior en Bolivia. Conoce nuestras carreras,admisión e institución.',
};

/**
 * Layout raíz del sitio público.
 *
 * Es una app independiente del portal privado: no comparte rutas ni
 * sesión con él. El botón "Acceder" apunta al portal (subdominio
 * configurable en NEXT_PUBLIC_URL_PANEL).
 */
export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body className="font-sans antialiased bg-background text-foreground">
        <ProveedorTema>
          <ProveedorInstitucion>
            <DisenoPublico>{children}</DisenoPublico>
          </ProveedorInstitucion>
        </ProveedorTema>
      </body>
    </html>
  );
}
