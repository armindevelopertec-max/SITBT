'use client';

import { Target, Eye, Shield, Star } from 'lucide-react';
import { usarInstitucion } from '@/contextos/ContextoInstitucional';



const valores = [
  { icono: <Target className="w-8 h-8" />, titulo: 'Excelencia Académica', descripcion: 'Estándares elevados en la formación técnica' },
  { icono: <Shield className="w-8 h-8" />, titulo: 'Integridad', descripcion: 'Formación en valores éticos y profesionales' },
  { icono: <Star className="w-8 h-8" />, titulo: 'Innovación', descripcion: 'Tecnología y métodos de enseñanza actualizados' },
];

export default function InstitutoPage() {
  const { institucion } = usarInstitucion();

  return (
    <div>
      {/* Encabezado */}
      <section className="relative h-72 sm:h-80 md:h-96 overflow-hidden bg-card banner-pagina">
        <div className="absolute inset-0">
          <img src="/images/banner-04.webp" alt="" className="w-full h-full object-cover object-[center_28%]" />
        </div>
        <div className="relative z-10 h-full flex items-center">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold text-white mb-3 sm:mb-4 drop-shadow-lg">
              {institucion.nombre}
            </h1>
            <p className="text-lg sm:text-xl text-cyan-300 drop-shadow">{institucion.lema}</p>
          </div>
        </div>
      </section>

      {/* Acerca de */}
      <section className="bg-background bg-plano bg-mancha py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-center">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-4 sm:mb-6">Sobre Nosotros</h2>
              <p className="text-muted-foreground mb-6">
                El {institucion.nombre} está orientado a formar profesionales técnicos idóneos, con una concepción de desarrollo regional y nacional, con mentalidad de emprendedores, innovadores, investigadores y propositivos.
              </p>
              <p className="text-muted-foreground mb-6">
                Nuestra formación es de calidad académica, con apertura a la participación sociocomunitaria para la formación real del varón y la mujer, acorde a las necesidades socioeconómicas del país.
              </p>
              <p className="text-muted-foreground">
                Formamos profesionales capaces de proponer soluciones a los problemas y necesidades del sector productivo y de servicios, bajo una visión emprendedora y articulada al desarrollo productivo regional y nacional.
              </p>
            </div>
            <div className="relative">
              <img src="/images/foto-instituto.webp" alt="Instituto" className="rounded-2xl object-cover w-full" />
            </div>
          </div>
        </div>
      </section>

      {/* Misión y Visión */}
      <section className="bg-card py-16 sm:py-24 border-y border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-2 gap-6 sm:gap-8">
            <div className="bg-muted border border-border rounded-xl p-6 sm:p-10">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-4 sm:mb-6">
                <Target className="w-6 h-6 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-foreground mb-3 sm:mb-4">Misión</h3>
              <p className="text-muted-foreground leading-relaxed text-sm sm:text-base">
                Somos un instituto tecnológico que avala la formación profesional con calidad académica, capaces de proponer soluciones a los problemas y necesidades del sector productivo y de servicios, relacionados con los rubros de nuestra oferta curricular, bajo una visión emprendedora y articulada al desarrollo productivo a nivel regional y nacional.
              </p>
            </div>
            <div className="bg-muted border border-border rounded-xl p-6 sm:p-10">
              <div className="w-12 h-12 sm:w-14 sm:h-14 bg-primary/10 text-primary rounded-xl flex items-center justify-center mb-4 sm:mb-6">
                <Eye className="w-6 h-6 sm:w-8 sm:h-8" />
              </div>
              <h3 className="text-xl sm:text-2xl font-bold text-foreground mb-3 sm:mb-4">Visión</h3>
              <p className="text-muted-foreground leading-relaxed text-sm sm:text-base">
                Ser un instituto tecnológico líder con calidad en la formación integral de profesionales, con pensamiento crítico, creativo y de emprendimiento, comprometidos con las políticas de desarrollo sostenible del país.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Valores */}
      <section className="bg-background bg-tuercas py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10 sm:mb-16">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">Nuestros Valores</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Principios que guían nuestra labor educativa
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6 sm:gap-8">
            {valores.map((value, indice) => (
              <div key={indice} className="text-center p-6 sm:p-8 bg-muted rounded-xl border border-border">
                <div className="w-14 h-14 sm:w-16 sm:h-16 bg-primary/10 text-primary rounded-xl flex items-center justify-center mx-auto mb-4 sm:mb-6">
                  {value.icono}
                </div>
                <h4 className="text-lg sm:text-xl font-bold text-foreground mb-2 sm:mb-3">{value.titulo}</h4>
                <p className="text-muted-foreground text-sm sm:text-base">{value.descripcion}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
}
