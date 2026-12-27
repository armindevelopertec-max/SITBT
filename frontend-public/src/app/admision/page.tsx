'use client';

import Link from 'next/link';
import { GraduationCap, CheckCircle, Users, BookOpen, CreditCard, FileText, ArrowRight, MapPin, Phone, Mail, Clock, ArrowRight as ArrowRightIcon } from 'lucide-react';
import { usarInstitucion } from '@/contextos/ContextoInstitucional';

const pasosProceso = [
  {
    paso: 1,
    titulo: 'Registro',
    descripcion: 'Acude a secretaría con tus datos personales y académicos para iniciar tu inscripción',
    icono: <FileText className="w-5 h-5" />,
  },
  {
    paso: 2,
    titulo: 'Verificación',
    descripcion: 'Presenta tus documentos originales en secretaría',
    icono: <CheckCircle className="w-5 h-5" />,
  },
  {
    paso: 3,
    titulo: 'Pago',
    descripcion: 'Realiza el pago de la matrícula',
    icono: <CreditCard className="w-5 h-5" />,
  },
  {
    paso: 4,
    titulo: 'Formalización',
    descripcion: 'Recibe tu comprobante y carnet de estudiante',
    icono: <Users className="w-5 h-5" />,
  },
];

const requisitos = [
  'Cédula de Identidad (original y 2 copias)',
  'Certificado de nacimiento (original y 2 copias)',
  'Título de bachiller o diploma (original y 2 copias)',
  'Fotografías tamaño carnet (4 unidades, fondo celeste)',
  'Certificado médico (original)',
  'Certificado de conducta (original)',
  'Pago de formulario (Bs. 150)',
];

const costos = [
  { monto: 'Bs. 150', concepto: 'Formulario de inscripción' },
  { monto: 'Bs. 400', concepto: 'Matrícula semestral' },
];



export default function AdmisionPage() {
  const { institucion } = usarInstitucion();

  return (
    <div>
      {/* Encabezado */}
      <section className="relative h-64 sm:h-80 overflow-hidden bg-card banner-pagina">
        <div className="absolute inset-0">
          <img src="/images/banner-02.webp" alt="Instituto Técnico de Bolivia" className="w-full h-full object-cover object-[center_28%]" />
        </div>
        <div className="relative z-10 h-full flex items-center">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-3 sm:mb-4 drop-shadow-lg">Admisión 2026</h1>
            <p className="text-lg sm:text-xl text-cyan-300 drop-shadow">
              Convierte tu vocación en tu profesión
            </p>
          </div>
        </div>
      </section>

      {/* Proceso */}
      <section className="bg-background bg-plano bg-mancha py-16 sm:py-24 border-y border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 sm:mb-16">
            <span className="inline-block px-4 py-1.5 bg-primary/10 text-primary-800 dark:text-primary-200 text-sm font-medium rounded-full mb-4">
              Proceso paso a paso
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground mb-4">
              Proceso de <span className="text-primary">Admisión</span>
            </h2>
            <p className="text-muted-foreground text-base sm:text-lg max-w-xl mx-auto">
              Sigue estos pasos para completar tu inscripción
            </p>
          </div>

          <div className="relative">
            <div className="absolute top-16 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-emerald-500 via-purple-500 to-orange-500 hidden md:block" />
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              {pasosProceso.map((paso, indice) => {
                const colores = [
                  { fondo: 'from-blue-500 to-cyan-500', texto: 'text-blue-600 dark:text-blue-400', fondoClaro: 'bg-blue-500/10', borde: 'border-blue-500/50', sombra: 'shadow-blue-500/50', fondoTarjeta: 'bg-blue-500/5' },
                  { fondo: 'from-emerald-500 to-teal-500', texto: 'text-emerald-600 dark:text-emerald-400', fondoClaro: 'bg-emerald-500/10', borde: 'border-emerald-500/50', sombra: 'shadow-emerald-500/50', fondoTarjeta: 'bg-emerald-500/5' },
                  { fondo: 'from-purple-500 to-pink-500', texto: 'text-purple-600 dark:text-purple-400', fondoClaro: 'bg-purple-500/10', borde: 'border-purple-500/50', sombra: 'shadow-purple-500/50', fondoTarjeta: 'bg-purple-500/5' },
                  { fondo: 'from-orange-500 to-amber-500', texto: 'text-orange-600 dark:text-orange-400', fondoClaro: 'bg-orange-500/10', borde: 'border-orange-500/50', sombra: 'shadow-orange-500/50', fondoTarjeta: 'bg-orange-500/5' },
                ];
                const c = colores[indice];
                return (
                  <div key={indice} className="relative text-center group">
                    <div className="relative z-10 flex flex-col items-center">
                      <div className={`w-20 h-20 bg-gradient-to-br ${c.fondo} rounded-full flex items-center justify-center shadow-2xl ${c.sombra} group-hover:scale-110 transition-all duration-500 mb-6 ring-8 ring-background`}>
                        <span className="text-white font-bold text-3xl">{paso.paso}</span>
                      </div>
                      <div className={`w-full ${c.fondoTarjeta} border ${c.borde} rounded-2xl p-6 backdrop-blur-sm group-hover:-translate-y-2 transition-all duration-300`}>
                        <div className={`w-14 h-14 ${c.fondoClaro} ${c.texto} rounded-2xl flex items-center justify-center mx-auto mb-4 group-hover:scale-110 transition-transform duration-300`}>
                          {paso.icono}
                        </div>
                        <h4 className="text-xl font-bold text-foreground mb-2">{paso.titulo}</h4>
                        <p className="text-foreground/80 text-sm">{paso.descripcion}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="text-center mt-16">
            <Link href="/contacto" className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-primary to-primary/80 text-primary-foreground font-bold rounded-xl hover:shadow-xl hover:shadow-primary/30 transition-all duration-300 hover:-translate-y-1">
              Solicitar información <ArrowRightIcon className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      {/* Requisitos y costos */}
      <section className="bg-muted bg-tuercas py-16 sm:py-24 border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-8 sm:gap-12">
            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-foreground mb-4 sm:mb-6">Requisitos</h3>
              <ul className="space-y-4">
                {requisitos.map((requisito, indice) => (
                  <li key={indice} className="flex items-start gap-3">
                    <CheckCircle className="w-5 h-5 text-primary mt-0.5 flex-shrink-0" />
                    <span className="text-foreground">{requisito}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xl sm:text-2xl font-bold text-foreground mb-4 sm:mb-6">Costos</h3>
              <div className="space-y-4">
                {costos.map((costo, indice) => (
                  <div key={indice} className="bg-muted border border-border rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-foreground">{costo.concepto}</span>
                    <span className="text-xl sm:text-2xl font-bold text-primary">{costo.monto}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 sm:mt-8 p-4 sm:p-6 bg-muted border border-border rounded-xl">
                <h4 className="font-semibold text-foreground mb-2">¿Necesitas información adicional?</h4>
                <p className="text-muted-foreground text-sm mb-4">
                  Contáctanos y te atenderemos personalmente
                </p>
                <Link href="/contacto" className="text-primary font-medium hover:text-primary flex items-center gap-1">
                  Ir a contacto <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>  

    </div>
  );
}
