'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Migas } from '@/componentes/iu/migas';
import { Tarjeta, ContenidoTarjeta, EncabezadoTarjeta, TituloTarjeta } from '@/componentes/iu/tarjeta';
import { Boton } from '@/componentes/iu/boton';
import { Entrada } from '@/componentes/iu/entrada';
import { Selector } from '@/componentes/iu/selector';
import { Modal } from '@/componentes/iu/modal';
import { api } from '@/libreria/api';
import { mensajeDeError } from '@/libreria/utilidades';
import { tienePermisoModulo } from '@/libreria/autenticacion';
import { usarAlmacenAutenticacion } from '@/almacen/almacen-autenticacion';
import { ArrowLeft, Save, Loader2, Star, User, Key } from 'lucide-react';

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

export default function PaginaNuevoEstudiante() {
  const router = useRouter();
  const { usuario } = usarAlmacenAutenticacion();
  const puedeGuardar =
    tienePermisoModulo(usuario, 'personas', 'crear') &&
    tienePermisoModulo(usuario, 'estudiantes', 'crear');
  const [personaCreadaId, setPersonaCreadaId] = useState<number | null>(null);
  const [cargando, setCargando] = useState(false);
  const [cargandoCarreras, setCargandoCarreras] = useState(true);
  const [cargandoPlanes, setCargandoPlanes] = useState(false);
  const [carreras, setCarreras] = useState<Carrera[]>([]);
  const [planesEstudio, setPlanesEstudio] = useState<PlanEstudio[]>([]);
  const [periodos, setPeriodos] = useState<{ gestion: Gestion; periodo: Periodo }[]>([]);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [modalCredenciales, setModalCredenciales] = useState<{ nombreUsuario: string; contrasena: string } | null>(null);

  const [datosPersona, setDatosPersona] = useState({
    ci: '',
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    fechaNacimiento: '',
    lugarNacimiento: '',
    lugarNacimientoOtro: '',
    genero: '',
    estadoCivil: '',
    nacionalidad: 'Boliviana',
    nacionalidadOtra: '',
    telefono: '',
    correo: '',
    direccion: '',
  });

  const fechaHoy = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; })();
  const [datosEstudiante, setDatosEstudiante] = useState({
    gestionAdmision: '',
    periodoIngresoId: '',
    fechaAdmision: fechaHoy,
    carreraId: '',
    planEstudioId: '',
    numeroFolder: '',
    codigoFormulario01: '',
    numeroTituloBachiller: '',
    fechaTituloBachiller: '',
  });

  const aMayusculas = (value: string) => value.toUpperCase();

  useEffect(() => {
    obtenerCarreras();
    obtenerGestiones();
  }, []);

  useEffect(() => {
    if (usuario && !puedeGuardar) {
      router.replace('/estudiantes');
    }
  }, [usuario, puedeGuardar, router]);

  useEffect(() => {
    if (datosEstudiante.carreraId) {
      obtenerPlanesEstudio(Number(datosEstudiante.carreraId));
    } else {
      setPlanesEstudio([]);
    }
  }, [datosEstudiante.carreraId]);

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
      const planes = respuesta.data || [];
      setPlanesEstudio(planes);
      const vigente = planes[0];
      if (vigente) {
        setDatosEstudiante((prev) => ({ ...prev, planEstudioId: String(vigente.id) }));
      }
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
            // Solo permitir el periodo abierto actual para registro rápido
            if (periodo.estado === 'abierto') {
              todosLosPeriodos.push({ gestion, periodo });
            }
          });
        }
      });

      const ordenados = todosLosPeriodos.sort((a, b) => {
        if (a.gestion.anio !== b.gestion.anio) return b.gestion.anio.localeCompare(a.gestion.anio);
        return a.periodo.numero.localeCompare(b.periodo.numero);
      });
      setPeriodos(ordenados);
      // Preseleccionar periodo abierto/actual por defecto (registro rápido)
      const abierto = ordenados.find((p) => p.periodo.estado === 'abierto') || ordenados.find((p) => p.gestion.esActual) || ordenados[0];
      if (abierto) {
        setDatosEstudiante((prev) => ({
          ...prev,
          gestionAdmision: prev.gestionAdmision || abierto.gestion.anio,
          periodoIngresoId: prev.periodoIngresoId || String(abierto.periodo.id),
        }));
      }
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

    if (!datosEstudiante.gestionAdmision || !datosEstudiante.periodoIngresoId) nuevosErrores.gestionAdmision = 'Debe existir un periodo abierto para registrar el ingreso';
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
    let personaIdCreadoEnEsteIntento: number | null = null;
    try {
      // El título de bachiller pertenece a la Persona: viaja en /personas, no en /estudiantes.
      const cargaPersona: Record<string, any> = {
        ...datosPersona,
        genero: datosPersona.genero,
        estado: 'activo',
        numeroTituloBachiller: datosEstudiante.numeroTituloBachiller.trim() || undefined,
        fechaTituloBachiller: datosEstudiante.fechaTituloBachiller || undefined,
      };
      // '' no es un estadoCivil válido para el backend: se omite la clave.
      if (!datosPersona.estadoCivil) delete cargaPersona.estadoCivil;

      // Reintento tras un fallo del 2º paso: reutiliza la persona ya creada.
      let personaId = personaCreadaId;
      if (!personaId) {
        const respuestaPersona = await api.post('/personas', cargaPersona);
        personaId = respuestaPersona.data.id;
        personaIdCreadoEnEsteIntento = personaId;
        setPersonaCreadaId(personaId);
      }

      const cargaEstudiante = {
        personaId: personaId,
        gestionAdmision: datosEstudiante.gestionAdmision,
        periodoIngresoId: datosEstudiante.periodoIngresoId ? Number(datosEstudiante.periodoIngresoId) : undefined,
        fechaAdmision: datosEstudiante.fechaAdmision,
        carreraId: Number(datosEstudiante.carreraId),
        planEstudioId: Number(datosEstudiante.planEstudioId),
        numeroFolder: datosEstudiante.numeroFolder || undefined,
        codigoFormulario01: datosEstudiante.codigoFormulario01 || undefined,
        estado: 'activo',
      };

      const respuesta = await api.post('/estudiantes', cargaEstudiante);

      if (respuesta.data.usuario) {
        setModalCredenciales(respuesta.data.usuario);
      } else {
        router.push('/estudiantes?guardado=1');
      }
    } catch (error: any) {
      console.error('Error al crear estudiante:', error);
      const detalle = mensajeDeError(error, 'Error al crear el estudiante');
      setErrores({
        submit: personaCreadaId || personaIdCreadoEnEsteIntento
          ? `${detalle} La persona ya fue creada: al reintentar solo se registrará el estudiante, sin duplicarla.`
          : detalle,
      });
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Boton variante="fantasma" tamano="icono" onClick={() => router.back()}>
          <ArrowLeft className="w-5 h-5" />
        </Boton>
        <Migas elementos={[
          { etiqueta: 'Estudiantes', href: '/estudiantes' },
          { etiqueta: 'Registro rápido' }
        ]} />
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Registro rápido de estudiante</h1>
          <p className="text-sm text-muted-foreground">Solo datos principales para reconocer al estudiante y poder cobrar. El expediente/complementos se completan después en <b>Admisión</b> (acción “Completar datos”).</p>
        </div>
      </div>

      <form onSubmit={enviarFormulario} className="space-y-6">
        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta>Datos personales (registro rápido)</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <Entrada
                  etiqueta="Cédula de Identidad *"
                  value={datosPersona.ci}
                  onChange={(e) => setDatosPersona({ ...datosPersona, ci: aMayusculas(e.target.value) })}
                  error={errores.ci}
                  placeholder="12345678"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Nombres *"
                  value={datosPersona.nombres}
                  onChange={(e) => setDatosPersona({ ...datosPersona, nombres: aMayusculas(e.target.value) })}
                  error={errores.nombres}
                  placeholder="Juan Carlos"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Apellido Paterno *"
                  value={datosPersona.apellidoPaterno}
                  onChange={(e) => setDatosPersona({ ...datosPersona, apellidoPaterno: aMayusculas(e.target.value) })}
                  error={errores.apellidoPaterno}
                  placeholder="Perez"
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Apellido Materno"
                  value={datosPersona.apellidoMaterno}
                  onChange={(e) => setDatosPersona({ ...datosPersona, apellidoMaterno: aMayusculas(e.target.value) })}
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
                <Selector
                  etiqueta="Lugar de Nacimiento"
                  value={datosPersona.lugarNacimiento}
                  onChange={(e) => {
                    const valor = e.target.value;
                    setDatosPersona({ ...datosPersona, lugarNacimiento: valor });
                  }}
                  opciones={[
                    { value: '', etiqueta: 'Seleccionar' },
                    { value: 'La Paz', etiqueta: 'La Paz' },
                    { value: 'Cochabamba', etiqueta: 'Cochabamba' },
                    { value: 'Santa Cruz', etiqueta: 'Santa Cruz' },
                    { value: 'Oruro', etiqueta: 'Oruro' },
                    { value: 'Potosí', etiqueta: 'Potosí' },
                    { value: 'Tarija', etiqueta: 'Tarija' },
                    { value: 'Chuquisaca', etiqueta: 'Chuquisaca' },
                    { value: 'Beni', etiqueta: 'Beni' },
                    { value: 'Pando', etiqueta: 'Pando' },
                    { value: 'Otra', etiqueta: 'Otra' },
                  ]}
                />
              </div>
              {datosPersona.lugarNacimiento === 'Otra' && (
                <div>
                  <Entrada
                    etiqueta="Especificar lugar de nacimiento"
                    value={datosPersona.lugarNacimientoOtro || ''}
                    onChange={(e) => setDatosPersona({ ...datosPersona, lugarNacimientoOtro: aMayusculas(e.target.value) })}
                    placeholder="Ingrese el lugar de nacimiento"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Género *</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="genero"
                      value="M"
                      checked={datosPersona.genero === 'M'}
                      onChange={(e) => setDatosPersona({ ...datosPersona, genero: e.target.value })}
                      className="w-4 h-4 text-primary-600 dark:text-primary-400 focus:ring-primary-500"
                    />
                    <span className="text-sm text-foreground">Masculino</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="genero"
                      value="F"
                      checked={datosPersona.genero === 'F'}
                      onChange={(e) => setDatosPersona({ ...datosPersona, genero: e.target.value })}
                      className="w-4 h-4 text-primary-600 dark:text-primary-400 focus:ring-primary-500"
                    />
                    <span className="text-sm text-foreground">Femenino</span>
                  </label>
                </div>
                {errores.genero && <p className="text-xs text-red-500 mt-1">{errores.genero}</p>}
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-2">Estado Civil</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="estadoCivil"
                      value="Soltera(o)"
                      checked={datosPersona.estadoCivil === 'Soltera(o)'}
                      onChange={(e) => setDatosPersona({ ...datosPersona, estadoCivil: e.target.value })}
                      className="w-4 h-4 text-primary-600 dark:text-primary-400 focus:ring-primary-500"
                    />
                    <span className="text-sm text-foreground">Soltero(a)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="estadoCivil"
                      value="Casada(o)"
                      checked={datosPersona.estadoCivil === 'Casada(o)'}
                      onChange={(e) => setDatosPersona({ ...datosPersona, estadoCivil: e.target.value })}
                      className="w-4 h-4 text-primary-600 dark:text-primary-400 focus:ring-primary-500"
                    />
                    <span className="text-sm text-foreground">Casado(a)</span>
                  </label>
                </div>
              </div>
              <div>
                <Selector
                  etiqueta="Nacionalidad"
                  value={datosPersona.nacionalidad}
                  onChange={(e) => {
                    const valor = e.target.value;
                    setDatosPersona({ ...datosPersona, nacionalidad: valor });
                  }}
                  opciones={[
                    { value: 'Boliviana', etiqueta: 'Boliviana' },
                    { value: 'Argentina', etiqueta: 'Argentina' },
                    { value: 'Peruana', etiqueta: 'Peruana' },
                    { value: 'Chilena', etiqueta: 'Chilena' },
                    { value: 'Brasileña', etiqueta: 'Brasileña' },
                    { value: 'Colombiana', etiqueta: 'Colombiana' },
                    { value: 'Venezolana', etiqueta: 'Venezolana' },
                    { value: 'Española', etiqueta: 'Española' },
                    { value: 'Otra', etiqueta: 'Otra' },
                  ]}
                />
              </div>
              {datosPersona.nacionalidad === 'Otra' && (
                <div>
                  <Entrada
                    etiqueta="Especificar nacionalidad"
                    value={datosPersona.nacionalidadOtra || ''}
                    onChange={(e) => setDatosPersona({ ...datosPersona, nacionalidadOtra: aMayusculas(e.target.value) })}
                    placeholder="Ingrese su nacionalidad"
                  />
                </div>
              )}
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
                  onChange={(e) => setDatosPersona({ ...datosPersona, direccion: aMayusculas(e.target.value) })}
                  placeholder="Av. 16 de Julio, La Paz"
                />
              </div>
            </div>
          </ContenidoTarjeta>
        </Tarjeta>

        <Tarjeta variante="conBorde">
          <EncabezadoTarjeta>
            <TituloTarjeta>Datos académicos (registro rápido)</TituloTarjeta>
          </EncabezadoTarjeta>
          <ContenidoTarjeta className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <Entrada
                  etiqueta="Gestión / Periodo de ingreso (abierto) *"
                  value={(() => {
                    const sel = periodos.find((p) => String(p.periodo.id) === datosEstudiante.periodoIngresoId);
                    return sel ? `${sel.periodo.numero}/${sel.gestion.anio} (abierto)` : '';
                  })()}
                  disabled
                  textoAyuda="Se toma automáticamente de la gestión/periodo abierto; no editable."
                  error={errores.gestionAdmision}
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
                  value={datosEstudiante.carreraId}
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
                  value={datosEstudiante.planEstudioId}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, planEstudioId: e.target.value })}
                  error={errores.planEstudioId}
                  opciones={planesEstudio.map(p => ({ value: p.id.toString(), etiqueta: `${p.numeroRm}` }))}
                  placeholder={cargandoPlanes ? 'Cargando...' : 'Seleccionar plan...'}
                  disabled={cargandoPlanes || !datosEstudiante.carreraId}
                />
              </div>
              <div>
                <Entrada
                  etiqueta="Número de Título de Bachiller *"
                  value={datosEstudiante.numeroTituloBachiller}
                  onChange={(e) => setDatosEstudiante({ ...datosEstudiante, numeroTituloBachiller: e.target.value })}
                  error={errores.numeroTituloBachiller}
                  placeholder="123456"
                  textoAyuda="Se verifica que no exista otro título igual en el sistema."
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
          <Boton type="submit" disabled={cargando || !puedeGuardar}>
            {cargando ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Guardando...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Guardar Estudiante
              </>
            )}
          </Boton>
        </div>
      </form>

      {modalCredenciales && (
        <Modal abierto={!!modalCredenciales} alCerrar={() => {
          setModalCredenciales(null);
          router.push('/estudiantes');
        }} titulo="Usuario Creado" tamano="mediano">
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              El estudiante ha sido registrado exitosamente. A continuación encontrará las credenciales de acceso al sistema:
            </p>
            <div className="bg-muted/40 p-4 rounded-lg space-y-3">
              <div className="flex items-center gap-3">
                <User className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Nombre de usuario</p>
                  <p className="font-mono font-medium">{modalCredenciales.nombreUsuario}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Key className="w-5 h-5 text-muted-foreground" />
                <div>
                  <p className="text-xs text-muted-foreground">Contraseña temporal</p>
                  <p className="font-mono font-medium">{modalCredenciales.contrasena}</p>
                </div>
              </div>
            </div>
            <p className="text-xs text-amber-600 dark:text-amber-400">
              ⚠️ Se recomienda que el estudiante cambie su contraseña después de iniciar sesión.
            </p>
            <div className="flex justify-end">
              <Boton onClick={() => {
                setModalCredenciales(null);
                router.push('/estudiantes');
              }}>
                Entendido
              </Boton>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
