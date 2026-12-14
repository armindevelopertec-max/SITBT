import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  AdendaAcademica,
  EstadoAdendaAcademica,
  TipoAdendaAcademica,
} from '../../entidades/adenda-academica.entidad';
import { Calificacion, EstadoCalificacionDefinitivo, EstadoRevisionCalificacion, MetodoPromedio } from '../../entidades/calificacion.entidad';
import {
  EstadoInscripcionMateria,
  InscripcionMateria,
} from '../../entidades/inscripcion-materia.entidad';
import { Periodo } from '../../entidades/periodo.entidad';
import { Estudiante } from '../../entidades/estudiante.entidad';
import { AuditoriaCalificacion } from '../../entidades/auditoria-calificacion.entidad';
import { RegistroAuditoria } from '../../entidades/registro-auditoria.entidad';
import { EstadoPeriodo } from '../../entidades/enumeraciones/estado-periodo.enumeracion';
import { estadoInscripcionSegunCalificacion } from '../../comun/estado-academico.helper';
import { NOTA_APROBACION } from '../materias-impartidas/calculo-academico.servicio';
import { CrearAdendaDto } from './dto/crear-adenda.dto';
import { ResolverAdendaDto } from './dto/resolver-adenda.dto';

export interface FiltrosAdenda {
  estado?: EstadoAdendaAcademica;
  tipo?: TipoAdendaAcademica;
  estudianteId?: number;
  periodoId?: number;
}

@Injectable()
export class ServicioAdendas {
  constructor(
    @InjectRepository(AdendaAcademica)
    private repositorioAdenda: Repository<AdendaAcademica>,
    @InjectRepository(Estudiante)
    private repositorioEstudiante: Repository<Estudiante>,
    @InjectRepository(Periodo)
    private repositorioPeriodo: Repository<Periodo>,
    @InjectRepository(InscripcionMateria)
    private repositorioInscripcion: Repository<InscripcionMateria>,
    @InjectRepository(Calificacion)
    private repositorioCalificacion: Repository<Calificacion>,
    private readonly fuenteDatos: DataSource,
  ) {}

  async crear(
    dto: CrearAdendaDto,
    usuarioId: number | null,
  ): Promise<AdendaAcademica> {
    const estudiante = await this.repositorioEstudiante.findOne({
      where: { id: dto.estudianteId },
    });
    if (!estudiante) {
      throw new NotFoundException(
        `Estudiante con ID ${dto.estudianteId} no encontrado`,
      );
    }

    let periodo: Periodo | null = null;
    let inscripcion: InscripcionMateria | null = null;

    if (dto.inscripcionMateriaId) {
      inscripcion = await this.repositorioInscripcion.findOne({
        where: { id: dto.inscripcionMateriaId },
        relations: ['materiaImpartida', 'materiaImpartida.periodo'],
      });
      if (!inscripcion) {
        throw new NotFoundException(
          `Inscripción con ID ${dto.inscripcionMateriaId} no encontrada`,
        );
      }
      if (inscripcion.estudianteId !== dto.estudianteId) {
        throw new BadRequestException(
          'La inscripción indicada no pertenece al estudiante de la adenda',
        );
      }
      periodo = inscripcion.materiaImpartida?.periodo ?? null;
    }

    if (periodo && dto.periodoId && dto.periodoId !== periodo.id) {
      throw new BadRequestException(
        'El período indicado no coincide con el período de la inscripción',
      );
    }

    if (!periodo && dto.periodoId) {
      periodo = await this.repositorioPeriodo.findOne({
        where: { id: dto.periodoId },
        relations: ['gestion'],
      });
      if (!periodo) {
        throw new NotFoundException(
          `Período con ID ${dto.periodoId} no encontrado`,
        );
      }
    }

    if (!periodo) {
      throw new BadRequestException(
        'La adenda debe indicar un período o una inscripción de una materia',
      );
    }

    if (
      periodo.estado !== EstadoPeriodo.CERRADO &&
      periodo.estado !== EstadoPeriodo.ARCHIVADO
    ) {
      throw new BadRequestException(
        `Solo se registran adendas sobre períodos cerrados o archivados; el período está en estado "${periodo.estado}". Mientras está abierto, la corrección se hace directamente en el libro.`,
      );
    }

    if (dto.tipo === TipoAdendaAcademica.NOTA) {
      if (!inscripcion) {
        throw new BadRequestException(
          'Una adenda de nota requiere la inscripción de la materia a corregir',
        );
      }
      this.convertirNota(dto.valorNuevo);
      const pendiente = await this.repositorioAdenda.findOne({
        where: {
          inscripcionMateriaId: inscripcion.id,
          tipo: TipoAdendaAcademica.NOTA,
          estado: EstadoAdendaAcademica.PENDIENTE,
        },
      });
      if (pendiente) {
        throw new BadRequestException(
          `Ya existe una adenda de nota pendiente (#${pendiente.id}) para esta inscripción`,
        );
      }
    }

    const adenda = this.repositorioAdenda.create({
      estudianteId: dto.estudianteId,
      periodoId: periodo.id,
      inscripcionMateriaId: inscripcion?.id ?? null,
      tipo: dto.tipo,
      campoAfectado: dto.campoAfectado ?? null,
      motivo: dto.motivo,
      valorAnterior:
        dto.valorAnterior === undefined || dto.valorAnterior === null
          ? null
          : String(dto.valorAnterior),
      valorNuevo:
        dto.valorNuevo === undefined || dto.valorNuevo === null
          ? null
          : String(dto.valorNuevo),
      documentoReferencia: dto.documentoReferencia ?? null,
      estado: EstadoAdendaAcademica.PENDIENTE,
      solicitadoPor: usuarioId,
    });

    const guardada = await this.repositorioAdenda.save(adenda);
    await this.registrarAuditoriaGeneral(
      this.fuenteDatos.manager,
      'crear',
      guardada,
      usuarioId,
    );
    return this.obtenerUno(guardada.id);
  }

  async listar(
    pagina = 1,
    limite = 20,
    filtros: FiltrosAdenda = {},
  ): Promise<{
    datos: AdendaAcademica[];
    total: number;
    pagina: number;
    limite: number;
  }> {
    const consulta = this.repositorioAdenda
      .createQueryBuilder('adenda')
      .leftJoinAndSelect('adenda.estudiante', 'estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .leftJoinAndSelect('adenda.periodo', 'periodo')
      .leftJoinAndSelect('periodo.gestion', 'gestion')
      .leftJoinAndSelect('adenda.inscripcionMateria', 'inscripcionMateria')
      .leftJoinAndSelect('inscripcionMateria.materiaImpartida', 'materiaImpartida')
      .leftJoinAndSelect('materiaImpartida.materia', 'materia')
      .leftJoinAndSelect('materiaImpartida.grupo', 'materiaImpartidaGrupo')
      .leftJoinAndSelect('adenda.solicitante', 'solicitante')
      .leftJoinAndSelect('solicitante.persona', 'solicitantePersona')
      .leftJoinAndSelect('adenda.resolutor', 'resolutor')
      .leftJoinAndSelect('resolutor.persona', 'resolutorPersona');

    if (filtros.estado) {
      consulta.andWhere('adenda.estado = :estado', { estado: filtros.estado });
    }
    if (filtros.tipo) {
      consulta.andWhere('adenda.tipo = :tipo', { tipo: filtros.tipo });
    }
    if (filtros.estudianteId) {
      consulta.andWhere('adenda.estudianteId = :estudianteId', {
        estudianteId: filtros.estudianteId,
      });
    }
    if (filtros.periodoId) {
      consulta.andWhere('adenda.periodoId = :periodoId', {
        periodoId: filtros.periodoId,
      });
    }

    const [datos, total] = await consulta
      .orderBy('adenda.creadoEn', 'DESC')
      .skip((pagina - 1) * limite)
      .take(limite)
      .getManyAndCount();

    return {
      datos: datos.map((adenda) => this.sanear(adenda)),
      total,
      pagina,
      limite,
    };
  }

  /**
   * Períodos históricos (cerrados o archivados) sobre los que se puede
   * registrar una adenda. Se expone bajo /adendas para que el panel no
   * dependa del permiso de configuración de gestiones.
   */
  async listarPeriodosDeAdenda(): Promise<Periodo[]> {
    return this.repositorioPeriodo
      .createQueryBuilder('periodo')
      .leftJoinAndSelect('periodo.gestion', 'gestion')
      .where('periodo.estado IN (:...estados)', {
        estados: [EstadoPeriodo.CERRADO, EstadoPeriodo.ARCHIVADO],
      })
      .orderBy('gestion.anio', 'DESC')
      .addOrderBy('periodo.numero', 'ASC')
      .getMany();
  }

  /**
   * Búsqueda acotada de estudiantes para el formulario de adendas. Incluye
   * estudiantes inactivos o egresados porque una corrección histórica puede
   * referirse a ellos.
   */
  async buscarEstudiantes(
    buscar: string,
    limite = 20,
  ): Promise<Estudiante[]> {
    const termino = String(buscar ?? '').trim().toLowerCase();
    if (!termino) {
      return [];
    }

    return this.repositorioEstudiante
      .createQueryBuilder('estudiante')
      .leftJoinAndSelect('estudiante.persona', 'persona')
      .leftJoinAndSelect('estudiante.carrera', 'carrera')
      .where(
        '(LOWER(estudiante.codigoInscripcion) LIKE :termino' +
          ' OR LOWER(persona.ci) LIKE :termino' +
          ' OR LOWER(persona.nombres) LIKE :termino' +
          ' OR LOWER(persona.apellidoPaterno) LIKE :termino' +
          ' OR LOWER(persona.apellidoMaterno) LIKE :termino)',
        { termino: `%${termino}%` },
      )
      .orderBy('estudiante.codigoInscripcion', 'DESC')
      .take(Math.min(Math.max(limite, 1), 50))
      .getMany();
  }

  /**
   * Inscripciones del estudiante en períodos cerrados/archivados, con la nota
   * definitiva vigente. Es la lista desde la que el panel elige la materia a
   * corregir con una adenda de nota.
   */
  async listarInscripcionesParaAdenda(
    estudianteId: number,
    periodoId?: number,
  ): Promise<
    Array<{
      id: number;
      materiaImpartidaId: number;
      materia: { id: number; codigo: string; nombre: string };
      grupo: { id: number; codigo: string | null; paralelo: string; semestre: number };
      periodo: {
        id: number;
        numero: string;
        nombre: string | null;
        estado: EstadoPeriodo;
        gestion: { id: number; anio: string } | null;
      };
      estado: EstadoInscripcionMateria;
      notaDefinitiva: number | null;
      estadoDefinitivo: EstadoCalificacionDefinitivo | null;
    }>
  > {
    const consulta = this.repositorioInscripcion
      .createQueryBuilder('im')
      .innerJoinAndSelect('im.materiaImpartida', 'mi')
      .innerJoinAndSelect('mi.materia', 'materia')
      .innerJoinAndSelect('mi.grupo', 'grupo')
      .innerJoinAndSelect('mi.periodo', 'periodo')
      .leftJoinAndSelect('periodo.gestion', 'gestion')
      .where('im.estudianteId = :estudianteId', { estudianteId })
      .andWhere('periodo.estado IN (:...estados)', {
        estados: [EstadoPeriodo.CERRADO, EstadoPeriodo.ARCHIVADO],
      });

    if (periodoId) {
      consulta.andWhere('periodo.id = :periodoId', { periodoId });
    }

    const inscripciones = await consulta
      .orderBy('gestion.anio', 'DESC')
      .addOrderBy('periodo.numero', 'DESC')
      .addOrderBy('materia.codigo', 'ASC')
      .getMany();

    const calificaciones = inscripciones.length
      ? await this.repositorioCalificacion.find({
          where: {
            inscripcionMateriaId: In(inscripciones.map((item) => item.id)),
          },
        })
      : [];
    const porInscripcion = new Map(
      calificaciones.map((calificacion) => [
        calificacion.inscripcionMateriaId,
        calificacion,
      ]),
    );

    return inscripciones.map((inscripcion) => {
      const materiaImpartida = inscripcion.materiaImpartida;
      const calificacion = porInscripcion.get(inscripcion.id);
      return {
        id: inscripcion.id,
        materiaImpartidaId: inscripcion.materiaImpartidaId,
        materia: {
          id: materiaImpartida.materia.id,
          codigo: materiaImpartida.materia.codigo,
          nombre: materiaImpartida.materia.nombre,
        },
        grupo: {
          id: materiaImpartida.grupo.id,
          codigo: materiaImpartida.grupo.codigo ?? null,
          paralelo: materiaImpartida.grupo.paralelo,
          semestre: materiaImpartida.grupo.semestre,
        },
        periodo: {
          id: materiaImpartida.periodo.id,
          numero: materiaImpartida.periodo.numero,
          nombre: materiaImpartida.periodo.nombre ?? null,
          estado: materiaImpartida.periodo.estado,
          gestion: materiaImpartida.periodo.gestion
            ? {
                id: materiaImpartida.periodo.gestion.id,
                anio: materiaImpartida.periodo.gestion.anio,
              }
            : null,
        },
        estado: inscripcion.estado,
        notaDefinitiva: calificacion?.notaDefinitiva ?? null,
        estadoDefinitivo: calificacion?.estadoDefinitivo ?? null,
      };
    });
  }

  async obtenerUno(id: number): Promise<AdendaAcademica> {
    const adenda = await this.repositorioAdenda.findOne({
      where: { id },
      relations: [
        'estudiante',
        'estudiante.persona',
        'periodo',
        'periodo.gestion',
        'inscripcionMateria',
        'inscripcionMateria.materiaImpartida',
        'inscripcionMateria.materiaImpartida.materia',
        'inscripcionMateria.materiaImpartida.grupo',
        'solicitante',
        'solicitante.persona',
        'resolutor',
        'resolutor.persona',
      ],
    });
    if (!adenda) {
      throw new NotFoundException(`Adenda con ID ${id} no encontrada`);
    }
    return this.sanear(adenda);
  }

  async aprobar(
    id: number,
    dto: ResolverAdendaDto,
    usuarioId: number | null,
  ): Promise<AdendaAcademica> {
    await this.fuenteDatos.transaction(async (manager) => {
      const adenda = await manager.findOne(AdendaAcademica, {
        where: { id },
      });
      if (!adenda) {
        throw new NotFoundException(`Adenda con ID ${id} no encontrada`);
      }
      if (adenda.estado !== EstadoAdendaAcademica.PENDIENTE) {
        throw new BadRequestException(
          `La adenda ya fue resuelta (estado: ${adenda.estado})`,
        );
      }

      if (!adenda.periodoId) {
        throw new BadRequestException('La adenda no tiene un período asociado');
      }
      const periodo = await manager.findOne(Periodo, {
        where: { id: adenda.periodoId },
      });
      if (!periodo) {
        throw new NotFoundException(
          `Período con ID ${adenda.periodoId} no encontrado`,
        );
      }
      if (
        periodo.estado !== EstadoPeriodo.CERRADO &&
        periodo.estado !== EstadoPeriodo.ARCHIVADO
      ) {
        throw new BadRequestException(
          `No se puede aplicar la adenda: el período está en estado "${periodo.estado}" y debe estar cerrado o archivado`,
        );
      }

      if (adenda.tipo === TipoAdendaAcademica.NOTA) {
        if (!adenda.inscripcionMateriaId) {
          throw new BadRequestException(
            'La adenda de nota no tiene una inscripción asociada',
          );
        }

        const inscripcion = await manager.findOne(InscripcionMateria, {
          where: { id: adenda.inscripcionMateriaId },
        });
        if (!inscripcion) {
          throw new NotFoundException(
            `Inscripción con ID ${adenda.inscripcionMateriaId} no encontrada`,
          );
        }
        if (inscripcion.estado === EstadoInscripcionMateria.RETIRADO) {
          throw new BadRequestException(
            'La inscripción está retirada; no se puede aplicar una nota. Corrija primero el retiro con una adenda de dato.',
          );
        }

        const nota = this.convertirNota(adenda.valorNuevo);
        let calificacion = await manager.findOne(Calificacion, {
          where: { inscripcionMateriaId: inscripcion.id },
        });
        const valorAnterior = calificacion?.notaDefinitiva ?? null;
        if (!calificacion) {
          calificacion = manager.create(Calificacion, {
            inscripcionMateriaId: inscripcion.id,
            estadoRevision: EstadoRevisionCalificacion.CERRADO,
            creadoPorId: usuarioId,
          });
        }

        calificacion.notaDefinitiva = nota;
        calificacion.estadoDefinitivo =
          nota >= NOTA_APROBACION
            ? EstadoCalificacionDefinitivo.APROBADO
            : EstadoCalificacionDefinitivo.REPROBADO;
        calificacion.promedioMetodo = MetodoPromedio.DEFINITIVO;
        calificacion.estadoRevision = EstadoRevisionCalificacion.CERRADO;
        calificacion.registradoPor = calificacion.registradoPor ?? usuarioId;
        calificacion.modificadoPorId = usuarioId;
        const guardada = await manager.save(calificacion);

        await manager.save(
          manager.create(AuditoriaCalificacion, {
            calificacionId: guardada.id,
            campoCambiado: 'nota_definitiva',
            valorAnterior:
              valorAnterior === null || valorAnterior === undefined
                ? null
                : String(valorAnterior),
            valorNuevo: String(nota),
            motivo: this.descripcionParaAuditoria(adenda),
            usuarioId,
          }),
        );

        const nuevoEstado = estadoInscripcionSegunCalificacion(
          guardada.estadoDefinitivo,
          inscripcion.estado,
        );
        if (nuevoEstado !== inscripcion.estado) {
          inscripcion.estado = nuevoEstado;
          await manager.save(inscripcion);
        }
      }

      adenda.estado = EstadoAdendaAcademica.APROBADA;
      adenda.resueltoPor = usuarioId;
      adenda.resueltoEn = new Date();
      adenda.motivoResolucion = dto.motivoResolucion ?? null;
      await manager.save(adenda);

      await this.registrarAuditoriaGeneral(
        manager,
        'aprobar',
        adenda,
        usuarioId,
      );
    });

    return this.obtenerUno(id);
  }

  async rechazar(
    id: number,
    dto: ResolverAdendaDto,
    usuarioId: number | null,
  ): Promise<AdendaAcademica> {
    await this.fuenteDatos.transaction(async (manager) => {
      const adenda = await manager.findOne(AdendaAcademica, {
        where: { id },
      });
      if (!adenda) {
        throw new NotFoundException(`Adenda con ID ${id} no encontrada`);
      }
      if (adenda.estado !== EstadoAdendaAcademica.PENDIENTE) {
        throw new BadRequestException(
          `La adenda ya fue resuelta (estado: ${adenda.estado})`,
        );
      }

      adenda.estado = EstadoAdendaAcademica.RECHAZADA;
      adenda.resueltoPor = usuarioId;
      adenda.resueltoEn = new Date();
      adenda.motivoResolucion = dto.motivoResolucion ?? null;
      await manager.save(adenda);

      await this.registrarAuditoriaGeneral(
        manager,
        'rechazar',
        adenda,
        usuarioId,
      );
    });

    return this.obtenerUno(id);
  }

  private convertirNota(valor: string | number | null | undefined): number {
    if (valor === null || valor === undefined || valor === '') {
      throw new BadRequestException(
        'La adenda de nota requiere un valor nuevo numérico entre 0 y 100',
      );
    }
    const nota = Number(valor);
    if (!Number.isInteger(nota) || nota < 0 || nota > 100) {
      throw new BadRequestException(
        'La nota de la adenda debe ser un número entero entre 0 y 100',
      );
    }
    return nota;
  }

  private descripcionParaAuditoria(adenda: AdendaAcademica): string {
    const documento = adenda.documentoReferencia
      ? ` Documento: ${adenda.documentoReferencia}.`
      : '';
    return `Adenda #${adenda.id}: ${adenda.motivo}.${documento}`.trim();
  }

  private async registrarAuditoriaGeneral(
    manager: DataSource['manager'],
    accion: string,
    adenda: AdendaAcademica,
    usuarioId: number | null,
  ): Promise<void> {
    await manager.save(
      manager.create(RegistroAuditoria, {
        usuarioId: usuarioId ?? undefined,
        accion,
        tabla: 'adendas_academicas',
        registroId: adenda.id,
        valorAnterior: adenda.valorAnterior ?? undefined,
        valorNuevo: adenda.valorNuevo ?? undefined,
      }),
    );
  }

  private sanear(adenda: AdendaAcademica): AdendaAcademica {
    return {
      ...adenda,
      solicitante: this.sanearUsuario(adenda.solicitante),
      resolutor: this.sanearUsuario(adenda.resolutor),
    };
  }

  private sanearUsuario(usuario: any): any {
    if (!usuario) return usuario;
    const { contrasenaHash, ...resto } = usuario;
    void contrasenaHash;
    return resto;
  }
}
