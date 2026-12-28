import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { MetodoPagoAbono } from '../../../entidades/abono-cargo.entidad';

export class CobrarPaqueteIngresoDto {
  @ApiProperty() @IsInt() @Min(1) estudianteId: number;
  @ApiProperty({ example: '2028' }) @IsString() @MaxLength(10) gestion: string;
  @ApiProperty({ example: 'II' }) @IsString() @MaxLength(10) periodo: string;
  @ApiProperty({ example: 150, description: 'Pago único de admisión (BOB)' })
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) montoPagoUnico: number;
  @ApiProperty({ example: 350, description: 'Matrícula semestral (BOB)' })
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) montoMatriculaSemestral: number;
  @ApiProperty({ enum: MetodoPagoAbono }) @IsEnum(MetodoPagoAbono) metodoPago: MetodoPagoAbono;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) referenciaPago?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() comprobanteUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fechaPago?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) reciboInterno?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) nroFacturaExterna?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() fechaEmisionFactura?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) claveIdempotencia?: string;
}
