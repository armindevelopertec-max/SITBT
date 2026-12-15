'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Migas } from '@/componentes/iu/migas';
import { BuscadorFiltro } from '@/componentes/iu/barra-filtros';
import { Boton } from '@/componentes/iu/boton';
import { Insignia } from '@/componentes/iu/insignia';
import { Tarjeta, ContenidoTarjeta } from '@/componentes/iu/tarjeta';
import {
  Tabla,
  EncabezadoTabla,
  CuerpoTabla,
  FilaTabla,
  CeldaEncabezado,
  CeldaTabla,
} from '@/componentes/iu/tabla';
import { api } from '@/libreria/api';
import type { MateriaEstudiante } from '@/tipos/portal-estudiante';
import { Loader2 } from 'lucide-react';

export default function PaginaMisMateriasEstudiante() {
  const [cargando, setCargando] = useState(true);
  const [materias, setMaterias] = useState<MateriaEstudiante[]>([]);
  const [busqueda, setBusqueda] = useState('');

  useEffect(() => {
    let activo = true;

    api
      .get('/estudiante/materias', { params: { incluirFinalizadas: true } })
      .then((respuesta) => {
        if (activo) setMaterias(respuesta.data || []);
      })
      .catch((error) => {
        console.error('Error al cargar las materias del estudiante:', error);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const lista = texto
      ? materias.filter((materia) => {
          const valores = [
            materia.materia?.nombre,
            materia.materia?.codigo,
            materia.grupo?.codigo,
            materia.grupo?.carrera?.nombre,
            materia.grupo?.turno?.nombre,
            materia.docente?.nombre,
          ];
          return valores.some((valor) =>
            (valor || '').toLowerCase().includes(texto),
          );
        })
      : [...materias];

    // Período más reciente primero (de abajo hacia arriba).
    const pesoPeriodo = (numero?: string | number | null) => {
      const texto = String(numero ?? '').trim().toUpperCase();
      return texto === 'II' || texto === '2'
        ? 2
        : texto === 'I' || texto === '1'
          ? 1
          : 0;
    };
    return lista.sort((a, b) => {
      const gestionA = Number(a.grupo?.periodo?.gestion ?? a.gestion ?? 0);
      const gestionB = Number(b.grupo?.periodo?.gestion ?? b.gestion ?? 0);
      if (gestionB !== gestionA) return gestionB - gestionA;

      const periodoA = pesoPeriodo(a.grupo?.periodo?.numero);
      const periodoB = pesoPeriodo(b.grupo?.periodo?.numero);
      if (periodoB !== periodoA) return periodoB - periodoA;

      const semestreA = a.grupo?.semestre ?? 0;
      const semestreB = b.grupo?.semestre ?? 0;
      if (semestreB !== semestreA) return semestreB - semestreA;

      return (a.materia?.nombre || '').localeCompare(b.materia?.nombre || '');
    });
  }, [busqueda, materias]);

  return (
    <div className="space-y-6">
      <Migas elementos={[{ etiqueta: 'Mis Materias' }]} />

      <div>
        <h1 className="text-2xl font-bold text-foreground">Mis Materias</h1>
        <p className="text-muted-foreground mt-1">
          Materias en las que estás inscrito, incluidas las ya aprobadas o
          reprobadas. Ingresa para consultar tus notas.
        </p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <BuscadorFiltro
          value={busqueda}
          onChange={setBusqueda}
          placeholder="Materia, grupo, docente o turno"
          className="w-full sm:max-w-sm"
        />
        <p className="text-sm text-muted-foreground">
          {cargando
            ? 'Cargando…'
            : `${filtradas.length} de ${materias.length} materia(s)`}
        </p>
      </div>

      <Tarjeta variante="conBorde">
        <ContenidoTarjeta className="p-0">
          {cargando ? (
            <div className="flex justify-center py-10">
              <Loader2 className="w-6 h-6 animate-spin text-primary-600 dark:text-primary-400" />
            </div>
          ) : filtradas.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              {materias.length === 0
                ? 'Todavía no tienes materias inscritas.'
                : 'No hay materias que coincidan con la búsqueda.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              {filtradas.some((materia) => materia.libroEstado === 'cerrado') && (
                <p className="flex items-center gap-2 px-4 pt-3 text-xs text-muted-foreground">
                  <span className="inline-block h-3 w-3 rounded-sm border border-border bg-muted/60 dark:bg-muted/30" />
                  Fondo gris: libro de calificaciones cerrado
                </p>
              )}
              <Tabla>
                <EncabezadoTabla>
                  <FilaTabla>
                    <CeldaEncabezado>Materia</CeldaEncabezado>
                    <CeldaEncabezado>Grupo</CeldaEncabezado>
                    <CeldaEncabezado>Docente</CeldaEncabezado>
                    <CeldaEncabezado>Turno</CeldaEncabezado>
                    <CeldaEncabezado>Periodo</CeldaEncabezado>
                    <CeldaEncabezado>Estado</CeldaEncabezado>
                    <CeldaEncabezado>Definitiva</CeldaEncabezado>
                    <CeldaEncabezado className="text-right">
                      Acciones
                    </CeldaEncabezado>
                  </FilaTabla>
                </EncabezadoTabla>
                <CuerpoTabla>
                  {filtradas.map((materia) => (
                    <FilaTabla
                      key={materia.inscripcionMateriaId}
                      className={
                        materia.libroEstado === 'cerrado'
                          ? 'bg-muted/40 dark:bg-muted/25'
                          : undefined
                      }
                      title={
                        materia.libroEstado === 'cerrado'
                          ? 'Libro de calificaciones cerrado'
                          : undefined
                      }
                    >
                      <CeldaTabla>
                        <div className="text-sm font-medium text-foreground">
                          {materia.materia?.nombre}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {materia.materia?.codigo}
                        </div>
                      </CeldaTabla>
                      <CeldaTabla>
                        <div className="text-sm">{materia.grupo?.codigo}</div>
                        <div className="text-xs text-muted-foreground">
                          {materia.grupo?.semestre}.º ·{' '}
                          {materia.grupo?.paralelo}
                        </div>
                      </CeldaTabla>
                      <CeldaTabla className="text-sm">
                        {materia.docente?.nombre || 'Sin docente asignado'}
                      </CeldaTabla>
                      <CeldaTabla className="text-sm">
                        {materia.grupo?.turno?.nombre || '—'}
                      </CeldaTabla>
                      <CeldaTabla className="text-sm">
                        {materia.grupo?.periodo
                          ? `${materia.grupo.periodo.gestion ?? ''} · Periodo ${materia.grupo.periodo.numero}`
                          : materia.gestion}
                      </CeldaTabla>
                      <CeldaTabla>
                        <Insignia
                          variante={
                            materia.estadoInscripcion === 'aprobado'
                              ? 'exito'
                              : materia.estadoInscripcion === 'reprobado'
                                ? 'error'
                                : 'primario'
                          }
                        >
                          {materia.estadoInscripcion}
                        </Insignia>
                      </CeldaTabla>
                      <CeldaTabla>
                        <Insignia
                          variante={
                            materia.calificacion?.notaDefinitiva != null
                              ? 'primario'
                              : 'contorno'
                          }
                        >
                          {materia.calificacion?.notaDefinitiva != null
                            ? materia.calificacion.notaDefinitiva
                            : '—'}
                        </Insignia>
                      </CeldaTabla>
                      <CeldaTabla className="text-right">
                        <Link
                          href={`/estudiante/materias/${materia.materiaImpartidaId}`}
                        >
                          <Boton variante="contorno" tamano="pequeno">
                            Ver notas
                          </Boton>
                        </Link>
                      </CeldaTabla>
                    </FilaTabla>
                  ))}
                </CuerpoTabla>
              </Tabla>
            </div>
          )}
        </ContenidoTarjeta>
      </Tarjeta>
    </div>
  );
}
