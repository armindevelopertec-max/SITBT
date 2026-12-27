import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { TipoCargoEstudiante } from '../../../entidades/cargo-estudiante.entidad';

export class CrearCargoEstudianteDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  estudianteId: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  periodoId?: number;

  @ApiProperty({ example: '2026' })
  @IsString()
  @MaxLength(10)
  gestion: string;

  @ApiPropertyOptional({ example: 'I' })
  @IsOptional()
  @IsString()
  @MaxLength(10)
  periodo?: string;

  @ApiProperty({ example: 'Mensualidad marzo' })
  @IsString()
  @MaxLength(120)
  concepto: string;

  @ApiProperty({ enum: TipoCargoEstudiante })
  @IsEnum(TipoCargoEstudiante)
  tipo: TipoCargoEstudiante;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 350.0 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  montoOriginal: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  descuento?: number;

  @ApiPropertyOptional({ example: '2026-03-31' })
  @IsOptional()
  @IsDateString()
  fechaVencimiento?: string;

  @ApiPropertyOptional({ description: 'Referencia de factura externa (SIAT/facturador), si existe' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  referenciaFacturaExterna?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emitidoFuera?: boolean;
}
