'use client';

import Link from 'next/link';
import { ArrowUpRight, MapPin, Phone, Mail, Menu, X, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { usarInstitucion } from '@/contextos/ContextoInstitucional';
import { enlaceAcceder } from '@/libreria/config';
import { SelectorTema } from './SelectorTema';

export default function DisenoPublico({ children }: { children: React.ReactNode }) {
  const { institucion } = usarInstitucion();
  const pathname = usePathname();
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);

  const nombreInstitucion = institucion.nombre;

  const elementosNav = [
    { href: '/', etiqueta: 'Inicio' },
    { href: '/carreras', etiqueta: 'Carreras' },
    { href: '/admision', etiqueta: 'Admisión' },
    { href: '/instituto', etiqueta: 'Instituto' },
    { href: '/contacto', etiqueta: 'Contacto' },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Barra de navegación */}
      <header className="sticky top-0 z-50 bg-dark-900/95 backdrop-blur-md border-b border-primary/30 shadow-lg shadow-black/20">
        <div className="h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 sm:h-[72px]">
            <Link href="/" className="flex items-center gap-3 group">
              <span className="p-1.5 rounded-xl bg-primary/15 ring-1 ring-primary/30 transition-colors group-hover:bg-primary/25">
                <img
                  src={institucion.logoUrl}
                  alt={nombreInstitucion}
                  className="h-9 w-9 object-contain transition-transform group-hover:scale-105"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </span>
              <div className="flex flex-col">
                <span className="text-sm sm:text-base font-bold text-white tracking-tight leading-tight max-w-[14rem] sm:max-w-none group-hover:text-primary transition-colors">
                  {nombreInstitucion}
                </span>
                <span className="text-[10px] sm:text-xs text-primary tracking-[0.18em] font-semibold">
                  TÉCNICO SUPERIOR
                </span>
              </div>
            </Link>

            <div className="hidden lg:flex items-center gap-8">
              {elementosNav.map((elemento) => {
                const activo = pathname === elemento.href;
                return (
                  <Link
                    key={elemento.href}
                    href={elemento.href}
                    className={`relative py-2 text-sm font-medium transition-colors after:absolute after:bottom-0 after:left-0 after:h-0.5 after:rounded-full after:transition-all after:duration-300 ${
                      activo
                        ? 'text-primary after:w-full after:bg-primary'
                        : 'text-slate-300 hover:text-primary after:w-0 after:bg-primary/60 hover:after:w-full'
                    }`}
                  >
                    {elemento.etiqueta}
                  </Link>
                );
              })}
            </div>

            <div className="hidden lg:flex items-center gap-3">
              <SelectorTema variante="oscuro" />
              <Link
                href={enlaceAcceder}
                className="px-4 py-2 border border-white/20 text-slate-200 text-sm font-medium rounded-lg hover:border-primary/60 hover:text-primary hover:bg-primary/10 transition-colors"
              >
                Acceder
              </Link>
              <Link
                href="/admision"
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-lg shadow-sm shadow-primary/30 hover:bg-primary/90 hover:shadow-md hover:shadow-primary/30 transition-all"
              >
                Admisión <ArrowUpRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="flex items-center gap-2 lg:hidden">
              <SelectorTema variante="oscuro" />
              <button
                onClick={() => setMenuMovilAbierto(!menuMovilAbierto)}
                className="p-2 -mr-2 text-slate-300 hover:text-primary rounded-lg transition-colors"
                aria-label={menuMovilAbierto ? 'Cerrar menú' : 'Abrir menú'}
                aria-expanded={menuMovilAbierto}
              >
                {menuMovilAbierto ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
              </button>
            </div>
          </div>

          {menuMovilAbierto && (
            <div className="lg:hidden py-4 border-t border-white/10 shadow-xl">
              <div className="flex flex-col gap-1">
                {elementosNav.map((elemento) => {
                  const activo = pathname === elemento.href;
                  return (
                    <Link
                      key={elemento.href}
                      href={elemento.href}
                      onClick={() => setMenuMovilAbierto(false)}
                      className={`flex items-center px-4 py-3 text-base font-medium rounded-lg border-l-2 transition-colors ${
                        activo
                          ? 'bg-primary/15 text-primary border-primary'
                          : 'border-transparent text-slate-300 hover:bg-white/5 hover:text-primary'
                      }`}
                    >
                      {elemento.etiqueta}
                    </Link>
                  );
                })}
                <Link
                  href={enlaceAcceder}
                  onClick={() => setMenuMovilAbierto(false)}
                  className="mt-2 px-4 py-3 border border-white/20 text-slate-200 text-base font-medium rounded-lg text-center hover:bg-white/5 transition-colors"
                >
                  Acceder
                </Link>
                <Link
                  href="/admision"
                  onClick={() => setMenuMovilAbierto(false)}
                  className="px-4 py-3 bg-primary text-primary-foreground text-base font-semibold rounded-lg text-center hover:bg-primary/90 transition-colors"
                >
                  Admisión
                </Link>
              </div>
            </div>
          )}
        </nav>
      </header>

      <main className="flex-1">{children}</main>

      {/* Pie de página */}
      <footer className="bg-dark-900 bg-tuercas text-slate-200 border-t border-primary/30">
        <div className="h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
            <div className="sm:col-span-2 lg:col-span-1">
              <div className="flex items-center gap-3 mb-4">
                <span className="p-1.5 rounded-xl bg-primary/15 ring-1 ring-primary/30">
                  <img
                    src={institucion.logoUrl}
                    alt={nombreInstitucion}
                    className="h-8 w-8 object-contain"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                </span>
                <div className="flex flex-col">
                  <span className="text-base lg:text-lg font-bold text-white leading-tight">{nombreInstitucion}</span>
                  <span className="text-[10px] text-primary tracking-[0.18em] font-semibold">TÉCNICO SUPERIOR</span>
                </div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">{institucion.lema}</p>
              <p className="text-slate-500 text-sm mt-2">
                {institucion.ciudad}, {institucion.pais}
              </p>
              <a
                href="https://wa.me/59175252479"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 mt-5 px-4 py-2 rounded-lg border border-primary/40 text-primary text-sm font-medium hover:bg-primary/10 transition-colors"
              >
                <MessageCircle className="w-4 h-4" /> WhatsApp
              </a>
            </div>

            <div>
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <span className="h-4 w-0.5 rounded-full bg-primary" /> Enlaces
              </h3>
              <ul className="space-y-3">
                {elementosNav.slice(1).map((elemento) => (
                  <li key={elemento.href}>
                    <Link href={elemento.href} className="text-slate-400 hover:text-primary transition-colors text-sm">
                      {elemento.etiqueta}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <span className="h-4 w-0.5 rounded-full bg-primary" /> Legal
              </h3>
              <ul className="space-y-3">
                <li>
                  <Link href="/legal/politica-privacidad" className="text-slate-400 hover:text-primary transition-colors text-sm">
                    Política de Privacidad
                  </Link>
                </li>
                <li>
                  <Link href={enlaceAcceder} className="text-slate-400 hover:text-primary transition-colors text-sm">
                    Portal de acceso
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-white mb-4 flex items-center gap-2">
                <span className="h-4 w-0.5 rounded-full bg-primary" /> Contacto
              </h3>
              <ul className="space-y-3 text-sm text-slate-400">
                <li className="flex items-start gap-3">
                  <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0 text-primary" />
                  <span>{institucion.direccion}, {institucion.ciudad}</span>
                </li>
                <li className="flex items-center gap-3">
                  <Phone className="w-4 h-4 flex-shrink-0 text-primary" />
                  <span>{institucion.telefono}</span>
                </li>
                <li className="flex items-center gap-3">
                  <Mail className="w-4 h-4 flex-shrink-0 text-primary" />
                  <span>{institucion.correo}</span>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 lg:mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-center sm:text-left text-sm text-slate-500">
              &copy; {new Date().getFullYear()} {nombreInstitucion}. Todos los derechos reservados.
            </p>
            <p className="text-sm text-slate-500 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" /> Formación técnica con excelencia
            </p>
          </div>
        </div>
      </footer>

      <a
        href="https://wa.me/59175252479"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Contactar por WhatsApp"
        className="fixed bottom-6 right-6 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 ring-4 ring-primary/20 transition-transform hover:scale-105 hover:bg-primary/90"
      >
        <svg viewBox="0 0 24 24" className="h-7 w-7 fill-current" aria-hidden="true">
          <path d="M20.52 3.48A11.94 11.94 0 0 0 12.02 0C5.4 0 .02 5.38.02 12c0 2.12.55 4.19 1.6 6.02L0 24l6.14-1.6A11.95 11.95 0 0 0 12.01 24h.01c6.61 0 11.99-5.38 11.99-12 0-3.2-1.25-6.21-3.49-8.52ZM12.02 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.64.95.97-3.55-.24-.37A9.86 9.86 0 0 1 2.22 12c0-5.4 4.4-9.8 9.81-9.8 2.62 0 5.08 1.02 6.93 2.88A9.74 9.74 0 0 1 21.82 12c0 5.4-4.4 9.8-9.8 9.8Zm5.38-7.34c-.29-.15-1.72-.85-1.99-.95-.27-.1-.46-.15-.66.15-.2.29-.76.95-.93 1.14-.17.2-.34.22-.63.07-.29-.15-1.23-.45-2.35-1.45-.87-.77-1.46-1.73-1.63-2.02-.17-.29-.02-.45.13-.6.13-.13.29-.34.44-.51.15-.17.2-.29.29-.49.1-.2.05-.37-.02-.52-.08-.15-.66-1.59-.91-2.18-.24-.58-.49-.5-.66-.51h-.56c-.2 0-.52.07-.79.37-.27.29-1.04 1.02-1.04 2.48 0 1.46 1.06 2.88 1.21 3.08.15.2 2.09 3.19 5.07 4.47.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.72-.7 1.96-1.38.24-.68.24-1.26.17-1.38-.07-.12-.27-.2-.56-.35Z" />
        </svg>
      </a>
    </div>
  );
}
