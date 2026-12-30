'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta, EncabezadoTarjeta, TituloTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada } from '@/componentes/iu/entrada';
import { Selector } from '@/componentes/iu/selector';
import { api } from '@/libreria/api';
import { mensajeDeError } from '@/libreria/utilidades';
import { tienePermisoModulo } from '@/libreria/autenticacion';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';
import { ArrowLeft, Save, Loader2 } from 'lucide-react';

interface Carrera {
  id: number;
  codigo: string;
  nombre: string;
  titulo: string;
}

interface PlanEstudio {
  id: number;
  carreraId: number;
  numeroRm: string;
}

interface Gestion {
  id: number;
  anio: string;
  tipoPeriodo: string;
  estado: string;
  esActual: boolean;
  periodos?: { id: number; numero: string; nombre: string; estado: string }[];
}

interface Periodo {
  id: number;
  numero: string;
  nombre: string;
  estado: string;
}

interface DatosEstudiante {
  id: number;
  personaId: number;
  codigoInscripcion: string;
  gestionAdmision: string;
  periodoIngresoId?: number | null;
  fechaAdmision: string;
  carreraId: number;
  planEstudioId: number;
  numeroFolder: string;
  codigoFormulario01: string;
  estado: string;
  persona?: {
    id: number;
    ci: string;
    nombres: string;
    apellidoPaterno: string;
    apellidoMaterno: string;
    fechaNacimiento: string;
    lugarNacimiento: string;
    genero: string;
    estadoCivil: string;
    nacionalidad: string;
    telefono: string;
    correo: string;
    direccion: string;
    numeroTituloBachiller?: string;
    fechaTituloBachiller?: string;
  };
}

export default function PaginaEditarEstudiante() {
  const router = useRouter();
  const parametros = useParams();
  const parametrosBusqueda = useSearchParams();
  const estudianteId = parametros.id as string;
  const { usuario } = usarAlmacenAutenticacion();
  const puedeGuardar =
    tienePermisoModulo(usuario, 'personas', 'actualizar') &&
    tienePermisoModulo(usuario, 'estudiantes', 'actualizar');
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [cargando, setCargando] = useState(false);
  const [cargandoCarreras, setCargandoCarreras] = useState(true);
  const [cargandoPlanes, setCargandoPlanes] = useState(false);
  const [cargandoInicial, setCargandoInicial] = useState(true);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [planesEstudio, setPlanesEstudio] = useState<PlanEstudio[]>([]);
  const [periodos, setPeriodos] = useState<{ gestion: Gestion; periodo: Periodo }[]>([]);
  const [errores, setErrores] = useState<Record<string, string>>({});

  const [datosPersona, setDatosPersona] = useState({
    ci: '',
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    fechaNacimiento: '',
    lugarNacimiento: '',
    genero: '',
    estadoCivil: '',
    nacionalidad: 'Boliviana',
    telefono: '',
    correo: '',
    direccion: '',
  });

  const [datosEstudiante, setDatosEstudiante] = useState({
    codigoInscripcion: '',
    gestionAdmision: '',
    periodoIngresoId: '',
    fechaAdmision: '',
    carreraId: '' as string | number,
    planEstudioId: '' as string | number,
    numeroFolder: '',
    codigoFormulario01: '',
    numeroTituloBachiller: '',
    fechaTituloBachiller: '',
    estado: 'activo',
  });

  useEffect(() => {
    obtenerCarreras();
    obtenerGestiones();
    if (estudianteId) {
      obtenerEstudiante();
    }
  }, [estudianteId]);

  useEffect(() => {
    if (usuario && !puedeGuardar) {
      router.replace('/estudiantes');
    }
  }, [usuario, puedeGuardar, router]);

  // Estudiantes guardados antes de esta corrección: sin periodoIngresoId pero
  // con gestionAdmision (año), se preselecciona el primer período de esa gestión.
  useEffect(() => {
    if (datosEstudiante.periodoIngresoId || !datosEstudiante.gestionAdmision || periodos.length === 0) return;
    const encontrado = periodos.find((p) => p.gestion.anio === datosEstudiante.gestionAdmision);
    if (encontrado) {
      setDatosEstudiante((prev) =>
        prev.periodoIngresoId ? prev : { ...prev, periodoIngresoId: String(encontrado.periodo.id) },
      );
    }
  }, [periodos, datosEstudiante.gestionAdmision, datosEstudiante.periodoIngresoId]);

  useEffect(() => {
    if (datosEstudiante.carreraId) {
      obtenerPlanesEstudio(Number(datosEstudiante.carreraId));
    } else {
      setPlanesEstudio([]);
    }
  }, [datosEstudiante.carreraId]);

  const obtenerEstudiante = async () => {
    try {
      setCargandoInicial(true);
      setErrorCarga(null);
      const respuesta = await api.get(`/estudiantes/${estudianteId}`);
      const estudiante: DatosEstudiante = respuesta.data;

      if (estudiante.persona) {
        setDatosPersona({
          ci: estudiante.persona.ci || '',
          nombres: estudiante.persona.nombres || '',
          apellidoPaterno: estudiante.persona.apellidoPaterno || '',
          apellidoMaterno: estudiante.persona.apellidoMaterno || '',
          fechaNacimiento: estudiante.persona.fechaNacimiento?.slice(0, 10) || '',
          lugarNacimiento: estudiante.persona.lugarNacimiento || '',
          genero: estudiante.persona.genero || '',
          estadoCivil: estudiante.persona.estadoCivil || '',
          nacionalidad: estudiante.persona.nacionalidad || 'Boliviana',
          telefono: estudiante.persona.telefono || '',
          correo: estudiante.persona.correo || '',
          direccion: estudiante.persona.direccion || '',
        });
      }

      setDatosEstudiante({
        codigoInscripcion: estudiante.codigoInscripcion || '',
        // Solo el año: el período viaja aparte en periodoIngresoId (nunca compuesto "2026-I").
        gestionAdmision: (estudiante.gestionAdmision || '').split('-')[0],
        periodoIngresoId: estudiante.periodoIngresoId ? String(estudiante.periodoIngresoId) : '',
        fechaAdmision: estudiante.fechaAdmision?.slice(0, 10) || '',
        carreraId: estudiante.carreraId || '',
        planEstudioId: estudiante.planEstudioId || '',
        numeroFolder: estudiante.numeroFolder || '',
        codigoFormulario01: estudiante.codigoFormulario01 || '',
        // El título vive en Persona, no en Estudiante.
        numeroTituloBachiller: estudiante.persona?.numeroTituloBachiller || '',
        fechaTituloBachiller: estudiante.persona?.fechaTituloBachiller?.slice(0, 10) || '',
        estado: estudiante.estado || 'activo',
      });
    } catch (error) {
      console.error('Error al cargar estudiante:', error);
      setErrorCarga(mensajeDeError(error, 'No se pudo cargar el estudiante'));
    } finally {
      setCargandoInicial(false);
    }
  };

  const obtenerCarreras = async () => {
    try {
      const respuesta = await api.get('/carreras/activos');
      setCarreras(respuesta.data || []);
    } catch (error) {
      console.error('Error al cargar carreras:', error);
    } finally {
      setCargandoCarreras(false);
    }
  };

  const obtenerPlanesEstudio = async (carreraId: number) => {
    setCargandoPlanes(true);
    try {
      const respuesta = await api.get(`/planes-estudio/actual/${carreraId}`);
      setPlanesEstudio(respuesta.data || []);
    } catch (error) {
      console.error('Error al cargar planes de estudio:', error);
    } finally {
      setCargandoPlanes(false);
    }
  };

  const obtenerGestiones = async () => {
    try {
      const respuesta = await api.get('/gestiones/activos');
      const todasLasGestiones: Gestion[] = respuesta.data || [];
      const todosLosPeriodos: { gestion: Gestion; periodo: Periodo }[] = [];

      todasLasGestiones.forEach((gestion) => {
        if (gestion.periodos && gestion.periodos.length > 0) {
          gestion.periodos.forEach((periodo: any) => {
            todosLosPeriodos.push({ gestion, periodo });
          });
        }
      });

      setPeriodos(todosLosPeriodos.sort((a, b) => {
        if (a.gestion.anio !== b.gestion.anio) return b.gestion.anio.localeCompare(a.gestion.anio);
        return a.periodo.numero.localeCompare(b.periodo.numero);
      }));
    } catch (error) {
      console.error('Error al cargar gestiones:', error);
    }
  };

  const validarFormulario = () => {
    const nuevosErrores: Record<string, string> = {};

    if (!datosPersona.ci) nuevosErrores.ci = 'CI es requerido';
    else if (datosPersona.ci.trim().length < 5) nuevosErrores.ci = 'El CI debe tener al menos 5 caracteres';
    if (!datosPersona.nombres) nuevosErrores.nombres = 'Nombres es requerido';
    if (!datosPersona.apellidoPaterno) nuevosErrores.apellidoPaterno = 'Apellido paterno es requerido';
    if (!datosPersona.fechaNacimiento) nuevosErrores.fechaNacimiento = 'Fecha de nacimiento es requerida';
    if (!datosPersona.genero) nuevosErrores.genero = 'Género es requerido';

    if (!datosEstudiante.codigoInscripcion) nuevosErrores.codigoInscripcion = 'Código de inscripción es requerido';
    if (!datosEstudiante.gestionAdmision) nuevosErrores.gestionAdmision = 'Gestión de ingreso es requerida';
    if (!datosEstudiante.fechaAdmision) nuevosErrores.fechaAdmision = 'Fecha de ingreso es requerida';
    if (!datosEstudiante.carreraId) nuevosErrores.carreraId = 'Carrera es requerida';
    if (!datosEstudiante.planEstudioId) nuevosErrores.planEstudioId = 'Plan de estudio es requerido';
    if (!datosEstudiante.numeroTituloBachiller?.trim()) nuevosErrores.numeroTituloBachiller = 'Número de título de bachiller es requerido';

    setErrores(nuevosErrores);
    return Object.keys(nuevosErrores).length === 0;
  };

  const enviarFormulario = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validarFormulario()) return;

    setCargando(true);
    try {
      const respuestaEstudiante = await api.get(`/estudiantes/${estudianteId}`);
      const estudiante: DatosEstudiante = respuestaEstudiante.data;

      // El título de bachiller pertenece a la Persona: viaja en /personas.
      const cargaPersonaEdicion: Record<string, any> = {
        ...datosPersona,
        genero: datosPersona.genero,
        estado: 'activo',
        numeroTituloBachiller: datosEstudiante.numeroTituloBachiller.trim() || undefined,
        fechaTituloBachiller: datosEstudiante.fechaTituloBachiller || undefined,
      };
      if (!datosPersona.estadoCivil) delete cargaPersonaEdicion.estadoCivil;
      await api.patch(`/personas/${estudiante.personaId}`, cargaPersonaEdicion);

      await api.patch(`/estudiantes/${estudianteId}`, {
        codigoInscripcion: datosEstudiante.codigoInscripcion,
        gestionAdmision: datosEstudiante.gestionAdmision,
        periodoIngresoId: datosEstudiante.periodoIngresoId ? Number(datosEstudiante.periodoIngresoId) : undefined,
        fechaAdmision: datosEstudiante.fechaAdmision,
        carreraId: Number(datosEstudiante.carreraId),
        planEstudioId: Number(datosEstudiante.planEstudioId),
        numeroFolder: datosEstudiante.numeroFolder || undefined,
        codigoFormulario01: datosEstudiante.codigoFormulario01 || undefined,
        estado: datosEstudiante.estado,
      });

      const destino =
        parametrosBusqueda.get('desde') === 'admision'
          ? `/admision-gestion?estudianteId=${estudianteId}&guardado=1`
          : '/estudiantes?guardado=1';
      router.push(destino);
    } catch (error: any) {
      console.error('Error al actualizar estudiante:', error);
      setErrores({ submit: mensajeDeError(error, 'Error al actualizar el estudiante') });
    } finally {
      setCargando(false);
    }
  };

  if (cargandoInicial) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Boton variante="fantasma" tamano="icono" onClick={() => router.back()}>
          <ArrowLeft className="w-5 h-5" />
        </Boton>
        <Migas elementos={[
          { etiqueta: 'Estudiantes', href: '/estudiantes' },
          { etiqueta: 'Editar Estudiante' }
        ]} />
      </div>

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Editar Estudiante</h1>
      </div>

      {errorCarga && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 dark:bg-red-900/30 px-4 py-3 text-sm text-red-800 dark:text-red-300">
          <span>{errorCarga}. El formulario no se puede guardar hasta cargar los datos actuales.</span>
          <Boton variante="contorno" tamano="pequeno" type="button" onClick={() => void obtenerEstudiante()}>
            Reintentar
          </Boton>
        </div>
      )}

      <form onSubmit={enviarFormulario} className="space-y-6">
        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta>Datos Personales</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <Entrada
                  etiqueta="Cédula de Identidad *"
                  value={datosPersona.ci}
                  onChange={(e) => setDatosPersona({ ...datosPersona, ci: e.target.value })}
                  error={errores.ci}
                  placeholder="12345678"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Nombres *"
                  value={datosPersona.nombres}
                  onChange={(e) => setDatosPersona({ ...datosPersona, nombres: e.target.value })}
                  error={errores.nombres}
                  placeholder="Juan Carlos"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Apellido Paterno *"
                  value={datosPersona.apellidoPaterno}
                  onChange={(e) => setDatosPersona({ ...datosPersona, apellidoPaterno: e.target.value })}
                  error={errores.apellidoPaterno}
                  placeholder="Perez"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Apellido Materno *"
                  value={datosPersona.apellidoMaterno}
                  onChange={(e) => setDatosPersona({ ...datosPersona, apellidoMaterno: e.target.value })}
                  error={errores.apellidoMaterno}
                  placeholder="Gomez"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Fecha de Nacimiento *"
                  type="date"
                  value={datosPersona.fechaNacimiento}
                  onChange={(e) => setDatosPersona({ ...datosPersona, fechaNacimiento: e.target.value })}
                  error={errores.fechaNacimiento}
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Lugar de Nacimiento"
                  value={datosPersona.lugarNacimiento}
                  onChange={(e) => setDatosPersona({ ...datosPersona, lugarNacimiento: e.target.value })}
                  placeholder="La Paz"
                />
              </div>
              <div>
                <Selector
                  etiqueta="Género *"
                  value={datosPersona.genero}
                  onChange={(e) => setDatosPersona({ ...datosPersona, genero: e.target.value })}
                  error={errores.genero}
                  opciones={[
                    { value: 'M', etiqueta: 'Masculino' },
                    { value: 'F', etiqueta: 'Femenino' },
                  ]}
                  placeholder="Seleccionar..."
                />
              </div>
              <div>
                <Selector
                  etiqueta="Estado Civil"
                  value={datosPersona.estadoCivil}
                  onChange={(e) => setDatosPersona({ ...datosPersona, estadoCivil: e.target.value })}
                  opciones={[
                    { value: 'Soltera(o)', etiqueta: 'Soltero(a)' },
                    { value: 'Casada(o)', etiqueta: 'Casado(a)' },
                    { value: 'Viuda(o)', etiqueta: 'Viudo(a)' },
                    { value: 'Divorciada(o)', etiqueta: 'Divorciado(a)' },
                  ]}
                  placeholder="Seleccionar..."
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Nacionalidad"
                  value={datosPersona.nacionalidad}
                  onChange={(e) => setDatosPersona({ ...datosPersona, nacionalidad: e.target.value })}
                  placeholder="Boliviana"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Teléfono"
                  value={datosPersona.telefono}
                  onChange={(e) => setDatosPersona({ ...datosPersona, telefono: e.target.value })}
                  placeholder="71234567"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Correo Electrónico"
                  type="email"
                  value={datosPersona.correo}
                  onChange={(e) => setDatosPersona({ ...datosPersona, correo: e.target.value })}
                  placeholder="correo@ejemplo.com"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <Entrada
                  etiqueta="Dirección"
                  value={datosPersona.direccion}
                  onChange={(e) => setDatosPersona({ ...datosPersona, direccion: e.target.value })}
                  placeholder="Av. 16 de Julio, La Paz"
                />
              </div>
            </div>
          </ContenidoTarjeta>
        </Tarjeta>

        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta>Datos del Estudiante</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <Entrada
                  etiqueta="Código de Inscripción *"
                  value={datosEstudiante.codigoInscripcion}
                  error={errores.codigoInscripcion}
                  readOnly
                  className="bg-muted/40"
                />
              </div>
              <div>
                <Selector
                  etiqueta="Gestión de Ingreso *"
                  value={datosEstudiante.periodoIngresoId}
                  onChange={(e) => {
                    const seleccionado = periodos.find((p) => String(p.periodo.id) === e.target.value);
                    setDatosEstudiante({
                      ...datosEstudiante,
                      periodoIngresoId: e.target.value,
                      gestionAdmision: seleccionado?.gestion.anio ?? datosEstudiante.gestionAdmision,
                    });
                  }}
                  error={errores.gestionAdmision}
                  opciones={periodos.map(p => ({
                    value: String(p.periodo.id),
                    etiqueta: `${p.periodo.numero}/${p.gestion.anio}${p.periodo.estado === 'abierto' ? ' ★' : ''}`,
                  }))}
                  placeholder="Seleccionar período..."
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Fecha de Ingreso *"
                  type="date"
                  value={datosEstudiante.fechaAdmision}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, fechaAdmision: e.target.value })}
                  error={errores.fechaAdmision}
                />
              </div>
              <div>
                <Selector
                  etiqueta="Carrera *"
                  value={String(datosEstudiante.carreraId)}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, carreraId: e.target.value, planEstudioId: '' })}
                  error={errores.carreraId}
                  opciones={carreras.map(c => ({ value: c.id.toString(), etiqueta: c.nombre }))}
                  placeholder={cargandoCarreras ? 'Cargando...' : 'Seleccionar carrera...'}
                  disabled={cargandoCarreras}
                />
              </div>
              <div>
                <Selector
                  etiqueta="Plan de Estudio *"
                  value={String(datosEstudiante.planEstudioId)}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, planEstudioId: e.target.value })}
                  error={errores.planEstudioId}
                  opciones={planesEstudio.map(p => ({ value: p.id.toString(), etiqueta: `${p.numeroRm}` }))}
                  placeholder={cargandoPlanes ? 'Cargando...' : 'Seleccionar plan...'}
                  disabled={cargandoPlanes || !datosEstudiante.carreraId}
                />
              </div>
              <div>
                <Selector
                  etiqueta="Estado"
                  value={datosEstudiante.estado}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, estado: e.target.value })}
                  opciones={[
                    { value: 'activo', etiqueta: 'Activo' },
                    { value: 'egresado', etiqueta: 'Egresado' },
                    { value: 'titulado', etiqueta: 'Titulado' },
                    { value: 'congelado', etiqueta: 'Congelado' },
                    { value: 'baja', etiqueta: 'Baja' },
                  ]}
                  placeholder="Seleccionar estado..."
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Número de Folder"
                  value={datosEstudiante.numeroFolder}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, numeroFolder: e.target.value })}
                  placeholder="F-001"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Código Formulario 01"
                  value={datosEstudiante.codigoFormulario01}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, codigoFormulario01: e.target.value })}
                  placeholder="FORM01-2024-001"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Número de Título de Bachiller *"
                  value={datosEstudiante.numeroTituloBachiller}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, numeroTituloBachiller: e.target.value })}
                  error={errores.numeroTituloBachiller}
                  placeholder="123456"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Fecha de Título de Bachiller"
                  type="date"
                  value={datosEstudiante.fechaTituloBachiller}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, fechaTituloBachiller: e.target.value })}
                />
              </div>
            </div>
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
          <Boton type="submit" disabled={cargando || !puedeGuardar || !!errorCarga}>
            {cargando ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Guardar Cambios
              </>
            )}
          </Boton>
        </div>
      </form>
    </div>
  );
}
