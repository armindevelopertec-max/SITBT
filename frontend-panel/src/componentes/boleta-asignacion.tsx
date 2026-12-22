'use client';

import { forwardRef } from 'react';

export interface MateriaBoleta {
  codigo: string;
  nombre: string;
  semestre: number;
  paralelo: string;
  turno: string;
}

export interface DatosBoletaAsignacion {
  institucion?: string;
  titulo?: string;
  subtitulo?: string;
  gestion: string;
  periodo: string;
  numeroBoleta?: string;
  fechaInscripcion: string;
  estudiante: {
    ci: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    nombres: string;
    codigo: string;
    carrera: string;
    plan?: string;
  };
  materias: MateriaBoleta[];
}

interface Props {
  datos: DatosBoletaAsignacion;
  className?: string;
}

function FilaDato({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0, textAlign: 'center' }}>
      <div style={{ fontSize: 9, fontWeight: 700, color: '#333', textTransform: 'uppercase' }}>
        {label}
      </div>
      <div
        style={{
          fontSize: 10.5,
          color: '#111',
          borderBottom: '1px solid #bbb',
          minHeight: 16,
          paddingBottom: 1,
          textAlign: 'center',
          overflowWrap: 'anywhere',
        }}
      >
        {value || '—'}
      </div>
    </div>
  );
}

export const BoletaAsignacion = forwardRef<HTMLDivElement, Props>(function BoletaAsignacion({ datos, className }, ref) {
  const inst = datos.institucion || 'Instituto Tecnológico “Boliviana de Tecnología”';
  const titulo = datos.titulo || `BOLETA DE INSCRIPCIÓN ${datos.periodo}/${datos.gestion}`;
  const subtitulo = datos.subtitulo ?? '';

  return (
    <div ref={ref} className={className} style={{ fontFamily: 'Arial, Helvetica, sans-serif', color: '#111', background: '#fff' }}>
      <style>{`
        .boleta-wrap { width: 210mm; min-height: auto; margin: 0 auto; background: #fff; padding: 12mm 14mm 10mm; box-sizing: border-box; border: 1px solid #d6d6d6; }
        .boleta-header { display:flex; align-items:center; gap:14px; padding-bottom: 0; margin-bottom: 0; }
        .boleta-logo { width: 72px; height: 72px; object-fit: contain; flex-shrink:0; }
        .boleta-inst { flex:1; text-align:center; }
        .boleta-inst-name { font-size: 17px; font-weight: 800; text-transform: uppercase; line-height: 1.25; margin:0; }
        .boleta-inst-sub { font-size: 9px; color:#444; margin-top:3px; }
        .boleta-title-text { margin:4px 0 0; font-size: 16px; font-weight: 800; letter-spacing: .2px; line-height: 1.2; text-align:center; }
        .boleta-subtitulo { margin:4px 0 0; font-size: 10px; font-weight: 700; color:#333; letter-spacing: .5px; text-align:center; }
        .boleta-section { margin-top: 14px; }
        .boleta-section-title { font-size: 10px; font-weight: 800; color:#14213d; border-bottom: 1px solid #14213d; padding-bottom: 3px; margin-bottom: 8px; text-transform: uppercase; letter-spacing: .4px; text-align:center; }
        .boleta-grid { display:grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; }
        .boleta-grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px 12px; }
        .boleta-grid-4 > div { gap: 4px !important; }
        .boleta-grid-4 > div > div:first-child { font-size: 8px !important; }
        .boleta-grid-4 > div > div:last-child { font-size: 10px !important; }
        .boleta-table { width:100%; border-collapse: collapse; font-size: 10px; text-align:center; }
        .boleta-table th { background:#f2f4f7; border:1px solid #8a8a8a; padding:6px 6px; font-size:9px; font-weight:800; text-align:center; }
        .boleta-table td { border:1px solid #9a9a9a; padding:6px 6px; vertical-align:top; text-align:center; }
        .boleta-table td.num { text-align:center; width:34px; }
        .boleta-table td.sem, .boleta-table td.par, .boleta-table td.tur { text-align:center; width:46px; }
        .boleta-note { margin-top: 14px; font-size: 9px; color:#333; line-height: 1.5; text-align: center; }
        .boleta-footer { margin-top: 22px; display:flex; justify-content:space-between; gap:20px; align-items:flex-end; }
        .boleta-signs { display:flex; gap: 40px; flex:1; }
        .boleta-sign { flex:1; text-align:center; padding-top: 28px; border-top: 1px solid #333; font-size: 9px; font-weight: 700; }
        .boleta-qr { text-align:center; width: 120px; flex-shrink:0; }
        .boleta-qr-label { font-size: 8px; color:#444; margin-top:4px; }
        .boleta-meta { margin-top: 10px; font-size: 9px; color:#444; display:flex; justify-content:space-between; gap:10px; }
        @media print {
          .boleta-wrap { border: none; margin: 0; width: auto; min-height: auto; padding: 10mm 10mm 8mm; }
        }
      `}</style>

      <div className="boleta-wrap">
        <div className="boleta-header">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" className="boleta-logo" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }} />
          <div className="boleta-inst">
            <p className="boleta-inst-name">{inst}</p>
            <h1 className="boleta-title-text">{titulo}</h1>
            {subtitulo ? <p className="boleta-subtitulo">{subtitulo}</p> : null}
          </div>
          <div style={{ width: 72 }} />
        </div>

        <div className="boleta-section">
          <div className="boleta-grid boleta-grid-4">
            <FilaDato label="Apellido paterno:" value={datos.estudiante.apellidoPaterno} />
            <FilaDato label="Apellido materno:" value={datos.estudiante.apellidoMaterno} />
            <FilaDato label="Nombres:" value={datos.estudiante.nombres} />
            <FilaDato label="C.I.:" value={datos.estudiante.ci} />
            <FilaDato label="Carrera:" value={datos.estudiante.carrera} />
            <FilaDato label="Código (Reg. único):" value={datos.estudiante.codigo} />
            <FilaDato label="Gestión / Período:" value={`${datos.periodo} / ${datos.gestion}`} />
            <FilaDato label="Plan:" value={datos.estudiante.plan || '—'} />
          </div>
        </div>

        <div className="boleta-section">
          <table className="boleta-table">
            <thead>
              <tr>
                <th style={{ width: 34, textAlign: 'center' }}>N.º</th>
                <th style={{ width: 90 }}>CÓDIGO</th>
                <th>MATERIA</th>
                <th style={{ width: 46, textAlign: 'center' }}>SEM</th>
                <th style={{ width: 46, textAlign: 'center' }}>PAR</th>
                <th style={{ width: 56, textAlign: 'center' }}>TUR</th>
              </tr>
            </thead>
            <tbody>
              {datos.materias.map((m, i) => (
                <tr key={`${m.codigo}-${i}`}>
                  <td className="num">{i + 1}</td>
                  <td>{m.codigo}</td>
                  <td>{m.nombre}</td>
                  <td className="sem">{m.semestre}</td>
                  <td className="par">{m.paralelo || '—'}</td>
                  <td className="tur">{m.turno || '—'}</td>
                </tr>
              ))}
              {datos.materias.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 12, color: '#666' }}>Sin materias registradas.</td>
                </tr>
              )}
            </tbody>
          </table>
          <div style={{ marginTop: 6, fontSize: 8.5, color: '#444', textAlign: 'center' }}>
            <strong>PAR:</strong> Paralelo &nbsp;&nbsp; <strong>TUR:</strong> Turno
          </div>
        </div>


        <div style={{ marginTop: 18, paddingTop: 8, borderTop: '1px solid #bbb', fontSize: 9, color: '#444', textAlign: 'center' }}>
          R.M. 1049/2023 · El Alto, Av. de los Héroes, Z. Ferropetrol N.º 11 · Tel. 75252479
        </div>
      </div>
    </div>
  );
});