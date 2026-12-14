import type { Metadata } from 'next';
import './globales.css';
import { ProveedorTema } from '@/tema/proveedor-tema';
import { ProveedorInstitucion } from '@/contextos/ContextoInstitucional';
import DisenoPublico from '@/componentes/diseno/DisenoPublico';

export const metadata: Metadata = {
  title: 'Instituto Tecnológico Boliviana de Tecnología',
  description:
    'Formación técnica superior en Bolivia. Conoce nuestras carreras, admisión e institución.',
  icons: {
    icon: [{ url: '/logo-instituto.webp', type: 'image/webp' }],
    shortcut: ['/logo-instituto.webp'],
    apple: [{ url: '/logo-instituto.webp' }],
  },
  openGraph: {
    title: 'Instituto Tecnológico Boliviana de Tecnología',
    description:
      'Formación técnica superior en Bolivia. Conoce nuestras carreras, admisión e institución.',
    images: [{ url: '/logo-instituto.webp' }],
    locale: 'es_BO',
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: 'Instituto Tecnológico Boliviana de Tecnología',
    description:
      'Formación técnica superior en Bolivia. Conoce nuestras carreras, admisión e institución.',
    images: ['/logo-instituto.webp'],
  },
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
