'use client';

import { Phone, Mail, MapPin, Clock, ArrowRight, MessageCircle } from 'lucide-react';
import { usarInstitucion } from '@/contextos/ContextoInstitucional';

export default function ContactoPage() {
  const { institucion } = usarInstitucion();

  return (
    <div>
      {/* Encabezado */}
      <section className="relative h-56 sm:h-64 overflow-hidden bg-card banner-pagina">
        <div className="absolute inset-0">
          <img src="/images/banner-01.webp" alt="" className="w-full h-full object-cover object-[center_28%]" />
        </div>
        <div className="relative z-10 h-full flex items-center">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
            <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold text-white mb-3 sm:mb-4 drop-shadow-lg">Contáctanos</h1>
            <p className="text-lg sm:text-xl text-cyan-300 drop-shadow">Estamos aquí para ayudarte</p>
          </div>
        </div>
      </section>

      {/* Información de contacto */}
      <section className="bg-background bg-plano py-16 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground mb-4 sm:mb-6">Información de contacto</h2>
          <p className="text-muted-foreground mb-6 sm:mb-8 text-sm sm:text-base">
            Estamos disponibles para atenderte. No dudes en contactarnos por cualquier consulta.
          </p>

          <div className="space-y-4 sm:space-y-6">
            <div className="flex items-start gap-3 sm:gap-4">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center flex-shrink-0">
                <MapPin className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-foreground mb-1">Dirección</h4>
                <p className="text-muted-foreground text-sm sm:text-base">
                  {institucion.direccion}<br />
                  {institucion.ciudad}, Bolivia
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center flex-shrink-0">
                <Phone className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-foreground mb-1">Teléfono</h4>
                <p className="text-muted-foreground">
                  {institucion.telefono}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center flex-shrink-0">
                <Mail className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-foreground mb-1">Correo electrónico</h4>
                <p className="text-muted-foreground">
                  {institucion.correo}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-primary/10 text-primary rounded-xl flex items-center justify-center flex-shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h4 className="font-semibold text-foreground mb-1">Horario de atención</h4>
                <p className="text-muted-foreground">
                  Lunes a Viernes: 08:00 - 18:00<br />
                  Sábados: 09:00 - 13:00
                </p>
              </div>
            </div>
          </div>

          <div className="mt-10 pt-8 border-t border-border">
            <h3 className="text-lg font-semibold text-foreground mb-4">WhatsApp</h3>
            <p className="text-muted-foreground text-sm sm:text-base">
              Contáctanos directamente por WhatsApp para una respuesta más rápida.
            </p>
            <a
              href="https://wa.me/59175252479"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 mt-3 sm:mt-4 text-primary font-medium hover:text-primary text-sm"
            >
              <MessageCircle className="w-4 h-4" />
              Abrir WhatsApp <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </section>

      {/* Mapa */}
      <section className="bg-card border-t border-border">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
          <h2 className="text-xl sm:text-2xl font-bold text-foreground mb-4 sm:mb-6 text-center">Nuestra Ubicación</h2>
          <div className="rounded-2xl overflow-hidden h-56 sm:h-72 md:h-80">
            <iframe
              src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d1893.8396095475862!2d-68.1708826691198!3d-16.504407754821006!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x915edff3f214c707%3A0x53da8aae1940d8d!2sInstiuto%20Boliviana%20de%20Tecnolog%C3%ADa!5e0!3m2!1ses-419!2sbo!4v1791038047614!5m2!1ses-419!2sbo"
              width="100%"
              height="100%"
              style={{ border: 0 }}
              allowFullScreen
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
