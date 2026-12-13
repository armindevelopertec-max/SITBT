import {
  IsBoolean,
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Datos para publicar una nueva versión de un plan de estudio a partir de uno
 * existente. La nueva versión queda vigente y la anterior pasa a histórico.
 */
export class NuevaVersionPlanEstudioDto {
  @ApiProperty({ example: 'RM-1234/2026' })
  @IsString()
  @MaxLength(50)
  numeroRm: string;

  @ApiProperty({ example: '2026-01-15' })
  @IsDateString()
  fechaRm: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  notas?: string;

  /** Copiar las materias de la versión origen (por defecto sí). */
  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  copiarMaterias?: boolean;
}
