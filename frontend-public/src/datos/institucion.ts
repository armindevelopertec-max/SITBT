export interface ConfiguracionInstitucional {
  nombre: string;
  nombreCorto: string;
  lema: string;
  logoUrl: string;
  direccion: string;
  telefono: string;
  correo: string;
  ciudad: string;
  pais: string;
}

/**
 * Datos institucionales del sitio público.
 *
 * Se sirven de forma estática para evitar llamadas al backend y que la
 * página pública cargue más rápido. Si cambia la identidad institucional,
 * actualizar este archivo y los recursos en /public.
 */
export const institucion: ConfiguracionInstitucional = {
  nombre: 'Instituto Tecnológico Boliviana de Tecnología',
  nombreCorto: 'Instituto Tecnológico Boliviana de Tecnología',
  lema: 'Conectando Mentes, Impulsando el Progreso',
  logoUrl: '/logo-instituto.webp',
  direccion: 'Av. de los Heroes, Z. Ferropetrol N.- 11',
  telefono: '+591 75252479',
  correo: 'bolivianadetecnologia.it@gmail.com',
  ciudad: 'El Alto',
  pais: 'Bolivia',
};
