'use client';

import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';

export interface DatosCredencialMatricula {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  ci: string;
  numeroMatricula: string;
  carrera: string;
  gestion: string;
  periodo?: string;
  fechaMatricula: string;
  /** URL de foto del estudiante (opcional). */
  fotoUrl?: string;
  /** Texto codificado en el QR (se muestra también como referencia). */
  qrTexto?: string;
  nivel?: string;
  regimen?: string;
  sede?: string;
  telefonoEmergencia?: string;
  nombreInstitucion?: string;
  logoUrl?: string;
}

interface Props {
  datos: DatosCredencialMatricula;
  /** Mostrar solo el anverso, solo el reverso o ambos. */
  lado?: 'anverso' | 'reverso' | 'ambos';
  className?: string;
}

const NAVY = '#14213d';
const GOLD = '#c89b3c';
const CREAM = '#faf7f1';

function Row({
  label,
  value,
  small,
  big,
  golden,
}: {
  label: string;
  value: string;
  small?: boolean;
  big?: boolean;
  golden?: boolean;
}) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div
        style={{
          fontSize: small ? 6.2 : 6.5,
          color: '#2f2f2f',
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          textAlign: 'center',
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: big ? 12.5 : small ? 9.2 : 9.8,
          fontWeight: 800,
          color: golden ? NAVY : '#141414',
          lineHeight: 1.2,
          textAlign: 'center',
          overflowWrap: 'anywhere',
        }}
      >
        {value || '—'}
      </div>
    </div>
  );
}

function splitInstName(name: string): string[] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) return words.length ? words : [''];
  const totalChars = words.join(' ').length;
  const half = totalChars / 2;
  const first: string[] = [];
  let acc = 0;
  for (const w of words) {
    const next = acc + (first.length ? 1 : 0) + w.length;
    if (first.length && next > half) break;
    first.push(w);
    acc = next;
  }
  const rest = words.slice(first.length);
  return rest.length ? [first.join(' '), rest.join(' ')] : [first.join(' ')];
}

function LogoBox({ url, size = 50 }: { url?: string; size?: number }) {
  const src = url && url.trim() ? url : '/logo.png';
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} />;
}

function PhotoBox({ url }: { url?: string }) {
  const [broken, setBroken] = useState(false);
  const size = 119;
  const box = {
    width: size,
    height: size,
    border: `1.5px solid ${NAVY}`,
    flexShrink: 0,
    background: '#fff',
  } as const;
  if (!url || broken) {
    return (
      <div
        style={{
          ...box,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#f2f2f2',
        }}
      >
        <svg
          width="46%"
          height="46%"
          viewBox="0 0 64 64"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <circle cx="32" cy="22" r="13" fill="#c4c4c4" />
          <path d="M9 62c0-13.5 10.3-22 23-22s23 8.5 23 22v2H9v-2z" fill="#c4c4c4" />
        </svg>
      </div>
    );
  }
  return (
    <div style={{ ...box, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        onError={() => setBroken(true)}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </div>
  );
}

function Watermark() {
  const src = '/logo.png';
  return (
    <div
      style={{
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '58%',
        zIndex: 0,
        pointerEvents: 'none',
        opacity: 0.12,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="" style={{ width: '100%', height: 'auto' }} />
    </div>
  );
}

function QrBloque({ texto }: { texto: string }) {
  // QR real (escaneable) usando qrcode.react.
  return (
    <QRCodeSVG
      value={texto || '-'}
      size={92}
      level="M"
      marginSize={1}
      bgColor="#FFFFFF"
      fgColor="#14213d"
    />
  );
}

/**
 * Credencial de matrícula con los mismos estilos/estructura del generador de credenciales de SGAITBT.
 * Tamaño base CR80 (85.6 x 54 mm) - aspect-ratio 85/55.
 */
export const CredencialMatricula = forwardRef<HTMLDivElement, Props>(function CredencialMatricula(
  { datos, lado = 'ambos', className },
  ref,
) {
  const instName =
    datos.nombreInstitucion?.trim() || 'Instituto Tecnológico “Boliviana de Tecnología”';
  const year = datos.gestion || String(new Date().getFullYear());
  const periodName = datos.periodo ? `${datos.periodo} / ${year}` : year;
  const surnames = [datos.apellidoPaterno, datos.apellidoMaterno].filter(Boolean).join(' ');
  const firstName = datos.nombres || '—';
  const careerName = datos.carrera || '—';
  const fecha = datos.fechaMatricula || '—';
  const instLines = splitInstName(instName.toUpperCase());

  const band = {
    minHeight: 62,
    background: '#14213d26',
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    padding: '8px 10px',
    position: 'relative' as const,
    zIndex: 1,
  };

  const containerRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const BASE_WIDTH = 340 * 2 + 24;
    const update = () => {
      const available = el.clientWidth - 8;
      const next = Math.min(Math.max(available / BASE_WIDTH, 0.6), 2.4);
      setZoom(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [lado]);

  const mostrarAnverso = lado === 'anverso' || lado === 'ambos';
  const mostrarReverso = lado === 'reverso' || lado === 'ambos';

  return (
    <div ref={ref} className={className}>
      <style>{`
        .cred-card {
          width: 340px;
          aspect-ratio: 85 / 55;
          border: 1px solid #333;
          border-radius: 6px;
          position: relative;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          box-shadow: 0 1px 2px rgba(0,0,0,0.08);
          font-family: Arial, Helvetica, sans-serif;
        }
        .cred-footer {
          text-align: center;
          padding-bottom: 10px;
        }
        @media print {
          .cred-card { box-shadow: none; break-inside: avoid; page-break-inside: avoid; }
        }
      `}</style>
      <div ref={containerRef} style={{ width: '100%' }}>
        <div
          id="credential-document"
          style={{
            display: 'flex',
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'flex-start',
            gap: 24,
            zoom: zoom as any,
          }}
        >
          {mostrarAnverso && (
            <div className="cred-card" style={{ background: CREAM }}>
              <Watermark />
              <div style={{ ...band, gap: 8, padding: '8px 8px' }}>
                <LogoBox url={datos.logoUrl} size={42} />
                <div style={{ minWidth: 0, flex: 1, textAlign: 'center' }}>
                  {instLines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: i === instLines.length - 1 ? 10 : 9.6,
                        fontWeight: 900,
                        color: '#0c1a2b',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {line}
                    </div>
                  ))}
                  <div
                    style={{
                      fontSize: 6.4,
                      color: '#3576a3',
                      fontWeight: 700,
                      fontStyle: 'italic',
                      fontFamily: '"Noto Serif", "Times New Roman", serif',
                      letterSpacing: 0.1,
                      marginTop: 2,
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    “Conectando Mentes, Impulsando el Progreso”
                  </div>
                </div>
                <div
                  style={{
                    background: GOLD,
                    color: NAVY,
                    borderRadius: 6,
                    padding: '4px 7px',
                    textAlign: 'center',
                    flexShrink: 0,
                    alignSelf: 'center',
                    minWidth: 64,
                  }}
                >
                  <div style={{ fontSize: 6, fontWeight: 700, letterSpacing: 0.3 }}>GESTIÓN</div>
                  <div style={{ fontSize: 9.2, fontWeight: 800, lineHeight: 1.15 }}>{periodName}</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 12, padding: '10px 12px', flex: 1 }}>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Row label="N.º de matrícula (Registro único)" value={datos.numeroMatricula} big golden />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px' }}>
                    <Row label="Apellidos" value={surnames} />
                    <Row label="Nombres" value={firstName} />
                    <Row label="Carrera" value={careerName} />
                    <Row label="Fecha" value={fecha} />
                  </div>
                </div>
                <PhotoBox url={datos.fotoUrl} />
              </div>
            </div>
          )}

          {mostrarReverso && (
            <div className="cred-card" style={{ background: CREAM }}>
              <Watermark />
              <div style={{ ...band, gap: 8, padding: '8px 10px' }}>
                <LogoBox url={datos.logoUrl} size={42} />
                <div style={{ minWidth: 0, flex: 1, textAlign: 'center' }}>
                  {instLines.map((line, i) => (
                    <div
                      key={i}
                      style={{
                        fontSize: i === instLines.length - 1 ? 10 : 9.6,
                        fontWeight: 900,
                        color: '#0c1a2b',
                        lineHeight: 1.2,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {line}
                    </div>
                  ))}
                  <div
                    style={{
                      fontSize: 6.4,
                      color: '#3576a3',
                      fontWeight: 700,
                      fontStyle: 'italic',
                      fontFamily: '"Noto Serif", "Times New Roman", serif',
                      letterSpacing: 0.1,
                      marginTop: 2,
                      lineHeight: 1.2,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    “Conectando Mentes, Impulsando el Progreso”
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 14, padding: '12px 14px', flex: 1, alignItems: 'center' }}>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Row label="Apellidos" value={surnames} small />
                  <Row label="Nombres" value={firstName} small />
                  <Row label="Carrera" value={careerName} small />
                  <Row label="Nivel" value={datos.nivel || '—'} small />
                </div>
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'center',
                    gap: 8,
                  }}
                >
                  <Row label="Fecha" value={fecha} small />
                  <Row label="C. de identidad" value={datos.ci || '—'} small />
                  <Row label="Registro único" value={datos.numeroMatricula} small />
                  <Row label="Gestión actual" value={periodName} small />
                </div>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                    flexShrink: 0,
                    justifyContent: 'center',
                  }}
                >
                  <QrBloque texto={datos.qrTexto || datos.numeroMatricula} />
                  <span
                    style={{ fontSize: 6.5, color: '#333', fontStyle: 'italic', textAlign: 'center' }}
                  >
                    Código QR de verificación
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
