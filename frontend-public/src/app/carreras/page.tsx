import Link from 'next/link';
import { ArrowRight, CheckCircle, Award, Clock, FileText, GraduationCap } from 'lucide-react';
import { carreras } from '@/datos/carreras';

export default function PaginaCarreras() {
  return (
    <div className="bg-background">
      {/* Encabezado */}
      <section className="relative h-64 sm:h-80 overflow-hidden bg-background">
        <div className="absolute inset-0 opacity-30">
          <img src="https://images.unsplash.com/photo-1562774053-701939374585?w=1920&q=80" alt="" className="w-full h-full object-cover" />
        </div>
        <div className="relative z-10 h-full flex items-center">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-foreground mb-3 sm:mb-4">Nuestras Carreras</h1>
            <p className="text-lg sm:text-xl text-primary">
              Programas técnicos superiores autorizados por el Ministerio de Educación
            </p>
          </div>
        </div>
      </section>

      {/* Carreras */}
      <section className="bg-background text-foreground py-16 sm:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="space-y-6 sm:space-y-8">
            {carreras.map((carrera) => {
              const semestres = new Set(carrera.materias.map((materia) => materia.semestre)).size;
              return (
                <div key={carrera.id} className="bg-muted rounded-2xl overflow-hidden">
                  <div className="md:flex">
                    <div className="md:w-1/3 relative">
                      <img
                        src={carrera.imagen}
                        alt={carrera.nombre}
                        className="w-full h-48 sm:h-64 md:h-full object-cover"
                      />
                    </div>

                    <div className="md:w-2/3 p-6 sm:p-8">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mb-4">
                        <div>
                          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-2">
                            <h2 className="text-xl sm:text-2xl font-bold">{carrera.nombre}</h2>
                            <span className="px-3 py-1 bg-green-500/20 text-green-400 text-sm rounded-full flex items-center gap-1 w-fit">
                              <CheckCircle className="w-4 h-4" />
                              Activo
                            </span>
                          </div>
                          <p className="text-primary font-medium text-sm sm:text-base">{carrera.titulo}</p>
                        </div>
                        <Link
                          href={`/admision/pre-registro?carrera=${carrera.id}`}
                          className="hidden md:flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-all"
                        >
                          Postular <ArrowRight className="w-4 h-4" />
                        </Link>
                      </div>

                      <p className="text-muted-foreground mb-4 sm:mb-6 text-sm sm:text-base">{carrera.descripcion}</p>

                      <div className="flex flex-wrap gap-4 sm:gap-6 text-sm text-muted-foreground mb-4 sm:mb-6">
                        <div className="flex items-center gap-2">
                          <Award className="w-4 h-4" />
                          <span>{carrera.area}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4" />
                          <span>{carrera.horasCarga} horas</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4" />
                          <span>{carrera.plan.numeroRm}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <GraduationCap className="w-4 h-4" />
                          <span>{semestres} semestres</span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-4">
                        <Link
                          href={`/carreras/${carrera.id}`}
                          className="inline-flex items-center gap-2 text-primary font-semibold hover:text-primary transition-colors text-sm sm:text-base"
                        >
                          Ver Malla Curricular <ArrowRight className="w-4 h-4" />
                        </Link>

                        <div className="mt-4 md:hidden">
                          <Link
                            href={`/admision/pre-registro?carrera=${carrera.id}`}
                            className="w-full flex items-center justify-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-all"
                          >
                            Postular <ArrowRight className="w-4 h-4" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-muted py-12 sm:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground mb-3 sm:mb-4">¿Quieres más información?</h2>
          <p className="text-muted-foreground mb-5 sm:mb-6 text-sm sm:text-base">
            Contáctanos o visítanos para conocer más sobre nuestras carreras.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 justify-center">
            <Link href="/contacto" className="px-5 sm:px-6 py-2.5 sm:py-3 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-all">
              Contactar
            </Link>
            <Link href="/admision/pre-registro" className="px-5 sm:px-6 py-2.5 sm:py-3 border-2 border-primary text-primary font-semibold rounded-lg hover:bg-primary/10 transition-all">
              Pre-registro
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
