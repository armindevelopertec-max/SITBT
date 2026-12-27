import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import {
  EstadoLiquidacionPersonal,
  TipoContratacionPersonal,
  TipoDocumentoLiquidacion,
} from '../../../entidades/liquidacion-personal.entidad';

export class CrearLiquidacionPersonalDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  personalId: number;

  @ApiProperty({ example: '2026' })
  @IsString()
  @MaxLength(10)
  gestion: string;

  @ApiProperty({ example: '2026-03', description: 'Periodo de la liquidación (mes o periodo académico)' })
  @IsString()
  @MaxLength(20)
  periodo: string;

  @ApiProperty({ enum: TipoContratacionPersonal })
  @IsEnum(TipoContratacionPersonal)
  tipoContratacion: TipoContratacionPersonal;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 3000.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  montoBruto: number;

  @ApiPropertyOptional({ example: 0, description: 'Descuentos/retenciones (informativo/contable configurable)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  descuentos?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenciaBancaria?: string;

  @ApiPropertyOptional({ enum: TipoDocumentoLiquidacion })
  @IsOptional()
  @IsEnum(TipoDocumentoLiquidacion)
  tipoDocumento?: TipoDocumentoLiquidacion;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenciaDocumento?: string;

  @ApiPropertyOptional({ description: 'Clave de idempotencia para evitar duplicados por reintento' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  claveIdempotencia?: string;
}

export class CambiarEstadoLiquidacionDto {
  @ApiProperty({ enum: [EstadoLiquidacionPersonal.APROBADO, EstadoLiquidacionPersonal.PAGADO, EstadoLiquidacionPersonal.ANULADO] })
  @IsEnum(EstadoLiquidacionPersonal)
  estado: EstadoLiquidacionPersonal;

  @ApiPropertyOptional({ description: 'Obligatorio al anular' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;

  @ApiPropertyOptional({ description: 'Fecha de pago (ISO). Por defecto ahora al marcar PAGADO.' })
  @IsOptional()
  @IsDateString()
  fechaPago?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  referenciaBancaria?: string;
}
