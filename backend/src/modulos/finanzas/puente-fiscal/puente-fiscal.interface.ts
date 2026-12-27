/**
 * Frontera para futura integración con facturación externa / SIAT.
 * El dominio financiero interno NO depende de una implementación concreta.
 */
export interface ResultadoEmisionFiscal {
  referenciaExterna: string;
  numeroDocumento?: string;
  emitidoEn: Date;
  metadatos?: Record<string, unknown>;
}

export interface SolicitudEmisionFiscal {
  cargoId: string;
  estudianteId: number;
  monto: number;
  moneda: 'BOB';
  concepto: string;
  periodo?: string;
  gestion: string;
}

export interface PuenteFiscal {
  emitirComprobanteCobro(solicitud: SolicitudEmisionFiscal): Promise<ResultadoEmisionFiscal>;
  anularComprobanteCobro(referenciaExterna: string, motivo: string): Promise<void>;
}

export const PUENTE_FISCAL = Symbol('PUENTE_FISCAL');
