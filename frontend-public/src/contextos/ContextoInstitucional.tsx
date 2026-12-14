'use client';

import { createContext, useContext, ReactNode } from 'react';
import { institucion, type ConfiguracionInstitucional } from '@/datos/institucion';

interface TipoContextoInstitucional {
  institucion: ConfiguracionInstitucional;
  cargando: boolean;
}

const ContextoInstitucional = createContext<TipoContextoInstitucional>({
  institucion,
  cargando: false,
});

export function usarInstitucion() {
  return useContext(ContextoInstitucional);
}

/**
 * Proveedor de identidad institucional.
 *
 * La web pública usa datos estáticos (sin consultar backend) para cargar
 * rápido y mantener la identidad institucional disponible desde el inicio.
 */
export function ProveedorInstitucion({ children }: { children: ReactNode }) {
  return (
    <ContextoInstitucional.Provider value={{ institucion, cargando: false }}>
      {children}
    </ContextoInstitucional.Provider>
  );
}
