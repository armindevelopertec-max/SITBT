import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { TipoCargoEstudiante } from '../../../entidades/cargo-estudiante.entidad';
import { MetodoPagoAbono } from '../../../entidades/abono-cargo.entidad';

export class CobrarAhoraDto {
  @ApiProperty() @IsInt() @Min(1) estudianteId: number;
  @ApiProperty({ example: '2026' }) @IsString() @MaxLength(10) gestion: string;
  @ApiPropertyOptional({ example: 'I' }) @IsOptional() @IsString() @MaxLength(10) periodo?: string;
  @ApiProperty({ example: 'Matrícula semestral' }) @IsString() @MaxLength(120) concepto: string;
  @ApiProperty({ enum: TipoCargoEstudiante }) @IsEnum(TipoCargoEstudiante) tipo: TipoCargoEstudiante;
  @ApiProperty({ example: 350 }) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) monto: number;
  @ApiPropertyOptional({ example: 0 }) @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) descuento?: number;
  @ApiProperty({ enum: MetodoPagoAbono }) @IsEnum(MetodoPagoAbono) metodoPago: MetodoPagoAbono;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) referenciaPago?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() comprobanteUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fechaPago?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fechaVencimiento?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) reciboInterno?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nroFacturaExterna?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fechaEmisionFactura?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) claveIdempotencia?: string;
}
