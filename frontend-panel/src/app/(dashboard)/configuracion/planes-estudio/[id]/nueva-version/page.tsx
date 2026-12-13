'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta, EncabezadoTarjeta, TituloTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada } from '@/componentes/iu/entrada';
import { api } from '@/libreria/api';
import { mensajeDeError } from '@/libreria/utilidades';
import { ArrowLeft, GitBranch, Loader2, Save } from 'lucide-react';

interface PlanOrigen {
  id: number;
  carreraId: number;
  numeroRm: string;
  fechaRm: string;
  estado: 'vigente' | 'historico';
  version: number;
  notas: string | null;
  carrera?: { id: number; codigo: string; nombre: string };
  materias?: Array<{ id: number }>;
}

export default function PaginaNuevaVersionPlan() {
  const router = useRouter();
  const parametros = useParams();
  const idPlan = parametros.id as string;

  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [planOrigen, setPlanOrigen] = useState<PlanOrigen | null>(null);
  const [noEncontrado, setNoEncontrado] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const [datosFormulario, setDatosFormulario] = useState({
    numeroRm: '',
    fechaRm: '',
    notas: '',
    copiarMaterias: true,
  });

  useEffect(() => {
    obtenerPlan();
  }, [idPlan]);

  const obtenerPlan = async () => {
    try {
      const respuesta = await api.get(`/planes-estudio/${idPlan}`);
      const plan: PlanOrigen = respuesta.data;
      setPlanOrigen(plan);
      setDatosFormulario((actual) => ({
        ...actual,
        notas: plan.notas || '',
      }));
    } catch (error) {
      console.error('Error al obtener el plan de origen:', error);
      setNoEncontrado(true);
    } finally {
      setCargando(false);
    }
  };

  const validarFormulario = () => {
    const nuevosErrores: Record<string, string> = {};

    if (!datosFormulario.numeroRm.trim()) nuevosErrores.numeroRm = 'Número RM es requerido';
    if (!datosFormulario.fechaRm) nuevosErrores.fechaRm = 'Fecha RM es requerida';

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const enviarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validarFormulario()) return;

    setGuardando(true);
    try {
      await api.post(`/planes-estudio/${idPlan}/nueva-version`, {
        numeroRm: datosFormulario.numeroRm.trim().toUpperCase(),
        fechaRm: datosFormulario.fechaRm,
        notas: datosFormulario.notas.trim() || undefined,
        copiarMaterias: datosFormulario.copiarMaterias,
      });

      router.push('/configuracion/planes-estudio');
    } catch (error) {
      setErrores({ submit: mensajeDeError(error, 'Error al crear la nueva versión') });
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" />
      </div>
    );
  }

  if (noEncontrado || !planOrigen) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Boton variante="fantasma" tamano="icono" onClick={() => router.back()}>
            <ArrowLeft className="w-5 h-5" />
          </Boton>
          <Migas elementos={[
            { etiqueta: 'Configuración', href: '/configuracion' },
            { etiqueta: 'Planes de Estudio', href: '/configuracion/planes-estudio' },
            { etiqueta: 'Nueva Versión' },
          ]} />
        </div>
        <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg">
          Plan de estudio no encontrado
        </div>
      </div>
    );
  }

  const cantidadMaterias = planOrigen.materias?.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Boton variante="fantasma" tamano="icono" onClick={() => router.back()}>
          <ArrowLeft className="w-5 h-5" />
        </Boton>
        <Migas elementos={[
          { etiqueta: 'Configuración', href: '/configuracion' },
          { etiqueta: 'Planes de Estudio', href: '/configuracion/planes-estudio' },
          { etiqueta: 'Nueva Versión' },
        ]} />
      </div>

      <div className="flex items-center gap-3">
        <GitBranch className="w-7 h-7 text-primary-600 dark:text-primary-400" />
        <h1 className="text-2xl font-bold text-foreground">Nueva versión de la malla</h1>
      </div>

      <Tarjeta variante="conBorde">
        <EncabezadoTarjeta>
          <TituloTarjeta>Plan de origen</TituloTarjeta>
        </EncabezadoTarjeta>
        <ContenidoTarjeta className="space-y-2 text-sm">
          <p>
            <span className="font-medium">Carrera:</span>{' '}
            {planOrigen.carrera?.nombre || planOrigen.carreraId}
          </p>
          <p>
            <span className="font-medium">Versión:</span> v{planOrigen.version} ({planOrigen.estado})
          </p>
          <p>
            <span className="font-medium">RM:</span> {planOrigen.numeroRm}
          </p>
          <p>
            <span className="font-medium">Materias registradas:</span> {cantidadMaterias}
          </p>
          <p className="text-muted-foreground pt-2">
            Al guardar, esta versión pasará a <strong>histórico</strong> y la nueva quedará
            <strong> vigente</strong>. La malla histórica no se podrá modificar.
          </p>
        </ContenidoTarjeta>
      </Tarjeta>

      <form onSubmit={enviarFormulario} className="space-y-6">
        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta>Datos de la nueva versión</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Entrada
                etiqueta="Número RM *"
                value={datosFormulario.numeroRm}
                onChange={(e) => setDatosFormulario({ ...datosFormulario, numeroRm: e.target.value.toUpperCase() })}
                error={errores.numeroRm}
                placeholder="RM 2026/001"
              />
              <Entrada
                etiqueta="Fecha RM *"
                type="date"
                value={datosFormulario.fechaRm}
                onChange={(e) => setDatosFormulario({ ...datosFormulario, fechaRm: e.target.value })}
                error={errores.fechaRm}
              />
            </div>

            <Entrada
              etiqueta="Notas"
              value={datosFormulario.notas}
              onChange={(e) => setDatosFormulario({ ...datosFormulario, notas: e.target.value })}
              placeholder="Notas adicionales..."
            />

            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-input"
                checked={datosFormulario.copiarMaterias}
                onChange={(e) => setDatosFormulario({ ...datosFormulario, copiarMaterias: e.target.checked })}
              />
              Copiar las {cantidadMaterias} materia(s) de la versión de origen, incluidos sus prerrequisitos
            </label>
          </ContenidoTarjeta>
        </Tarjeta>

        {errores.submit && (
          <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 text-red-700 dark:text-red-300 px-4 py-3 rounded-lg">
            {errores.submit}
          </div>
        )}

        <div className="flex justify-end gap-3">
          <Boton variante="contorno" type="button" onClick={() => router.back()}>
            Cancelar
          </Boton>
          <Boton type="submit" disabled={guardando}>
            {guardando ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Publicando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Publicar nueva versión
              </>
            )}
          </Boton>
        </div>
      </form>
    </div>
  );
}
